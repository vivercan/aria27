#!/usr/bin/env python3
"""Owner-operated CompreFace 1.2.0 credential rotation; no secrets in output/files.

Run interactively on the existing host. --resume saves the current model key
without rotating again after an interrupted change. Activation remains separate.
"""
import argparse
import base64
import getpass
import http.cookiejar
import json
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
import warnings

FACE = "https://104.248.119.60.nip.io"
AURORA = "https://aurora.jjcrm27.com"
APP = "18bdba8c-d87e-4d04-a1f2-552b2c3b411a"
MODEL = "59ad3d59-4ce3-4c35-aabc-5d1ee415f2c7"
MODEL_PATH = f"/admin/app/{APP}/model/{MODEL}"
MAX_BYTES = 65536


class SafeError(Exception):
    """Only fixed, non-sensitive messages may be printed."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Client:
    def __init__(self, origin):
        if origin not in (FACE, AURORA):
            raise SafeError("Destino no autorizado.")
        self.origin = origin
        self.cookies = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({}), NoRedirect(),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()),
            urllib.request.HTTPCookieProcessor(self.cookies),
        )

    def call(self, method, path, *, payload=None, form=None, headers=None, status_only=False):
        if not path.startswith("/") or path.startswith("//"):
            raise SafeError("Ruta no autorizada.")
        hdr = {"Accept": "application/json", "Cache-Control": "no-store"}
        if self.origin == AURORA:
            hdr["Origin"] = AURORA
        hdr.update(headers or {})
        data = None
        if payload is not None:
            hdr["Content-Type"] = "application/json"
            data = json.dumps(payload).encode()
        elif form is not None:
            hdr["Content-Type"] = "application/x-www-form-urlencoded"
            data = urllib.parse.urlencode(form).encode()
        req = urllib.request.Request(self.origin + path, data=data, headers=hdr, method=method)
        try:
            with self.opener.open(req, timeout=30) as response:
                if status_only:
                    return response.status
                raw = response.read(MAX_BYTES + 1)
                if len(raw) > MAX_BYTES:
                    raise SafeError("Respuesta demasiado grande; se detuvo la operación.")
                result = json.loads(raw)
                if not isinstance(result, dict):
                    raise SafeError("Respuesta inesperada; se detuvo la operación.")
                return result
        except urllib.error.HTTPError as error:
            status = error.code
            error.close()  # Provider error bodies may contain the API key.
            if status_only:
                return status
            raise SafeError(f"Solicitud rechazada (HTTP {status}); no se muestra su contenido.") from None
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            raise SafeError("No se pudo confirmar la respuesta HTTPS; no se repetirá la escritura.") from None


def model_data(data):
    if (data.get("id") != MODEL or data.get("name") != "FaceID27"
            or data.get("type") != "RECOGNITION"):
        raise SafeError("El servicio no coincide con FaceID27. No se continúa.")
    key = data.get("apiKey")
    try:
        if not isinstance(key, str) or str(uuid.UUID(key)) != key.lower():
            raise ValueError()
    except (ValueError, TypeError, AttributeError):
        raise SafeError("El servicio no devolvió una clave válida.") from None
    counts = (data.get("subjectCount"), data.get("imageCount"))
    if any(type(n) is not int or n < 0 for n in counts):
        raise SafeError("No se pudo comprobar el recuento de la colección.")
    return key, counts


def settings(aurora):
    result = aurora.call("GET", "/api/aurora/faceid").get("settings")
    if not isinstance(result, dict) or result.get("enabled") is not False:
        raise SafeError("FaceID debe estar en pausa antes de este procedimiento.")
    return result


def rotate_and_save(face, aurora, token, aurora_password, *, resume=False,
                    confirm=input, report=print):
    auth = {"Authorization": "Bearer " + token}
    before = face.call("GET", MODEL_PATH, headers=auth)
    previous_key, before_counts = model_data(before)
    settings(aurora)
    report(f"FaceID27 confirmado: {before_counts[0]} persona(s), {before_counts[1]} imagen(es).")
    word = "GUARDAR" if resume else "ROTAR"
    report("Se conservará la colección y se guardará la conexión en Aurora. Puede haber una pausa breve.")
    if confirm(f"Escribe {word} para confirmar, o Enter para cancelar: ").strip() != word:
        raise SafeError("Cancelado sin cambios de credencial.")
    current = before
    if not resume:
        # Never repeat this PUT, including after timeout. GET reconciles its result.
        try:
            face.call("PUT", MODEL_PATH + "/apikey", headers=auth)
        except SafeError:
            report("Respuesta de renovación incierta; se consultará el estado sin repetir el cambio.")
        current = face.call("GET", MODEL_PATH, headers=auth)
    key, counts = model_data(current)
    if not resume and key == previous_key:
        raise SafeError("La clave no cambió. No se repetirá la renovación automáticamente.")
    if counts != before_counts:
        raise SafeError("El recuento cambió durante la operación. Se requiere revisión; no se activa FaceID.")
    result = aurora.call("POST", "/api/aurora/faceid", payload={
        "action": "configure", "key": key, "password": aurora_password,
    })
    if result.get("ok") is not True:
        raise SafeError("Aurora no confirmó el guardado. Usa --resume; no renueves otra vez.")
    saved = settings(aurora)
    if saved.get("configured") is not True or not saved.get("verified_at"):
        raise SafeError("Aurora no confirmó la comprobación de conexión.")
    # Check the endpoint with the new key before interpreting an old-key 404.
    path = "/api/v1/recognition/subjects/"
    if face.call("GET", path, headers={"x-api-key": key}, status_only=True) != 200:
        raise SafeError("La comprobación final de la clave nueva no fue correcta.")
    old_status = None
    if not resume:
        old_status = face.call("GET", path, headers={"x-api-key": previous_key}, status_only=True)
        if old_status not in (401, 403, 404):
            raise SafeError("No se confirmó el rechazo de la clave anterior. FaceID sigue en pausa.")
    final_key, final_counts = model_data(face.call("GET", MODEL_PATH, headers=auth))
    if final_key != key or final_counts != before_counts:
        raise SafeError("El estado del modelo cambió. Se requiere revisión antes de activar.")
    return {"configured": True, "enabled": False, "collection_unchanged": True,
            "subjects": counts[0], "images": counts[1], "old_key_http_status": old_status,
            "rotated_this_run": not resume}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--resume", action="store_true", help="Guardar la clave actual sin volver a renovarla")
    args = parser.parse_args()
    if not sys.stdin.isatty():
        raise SafeError("Abre una terminal interactiva. No enviar contraseñas por argumentos ni tuberías.")
    warnings.simplefilter("error", getpass.GetPassWarning)
    face, aurora = Client(FACE), Client(AURORA)
    logged_in = False
    print("AURORA · cambio de conexión facial. No se muestran ni guardan claves en archivos.")
    try:
        email = input("Correo administrador de CompreFace: ").strip()
        password = getpass.getpass("Contraseña de CompreFace (no se verá al escribir): ")
        # These are the official UI client constants, not an account credential.
        client = base64.b64encode(b"CommonClientId:password").decode()
        response = face.call("POST", "/admin/oauth/token", form={
            "username": email, "password": password, "grant_type": "password",
        }, headers={"Authorization": "Basic " + client})
        token = response.get("access_token")
        del password, response
        if not isinstance(token, str) or not token or "\n" in token or "\r" in token:
            raise SafeError("CompreFace no confirmó el inicio de sesión.")
        aurora_password = getpass.getpass("Contraseña de Aurora (no se verá al escribir): ")
        response = aurora.call("POST", "/api/aurora/auth", payload={
            "username": "Aurora", "password": aurora_password,
        })
        if response.get("ok") is not True:
            raise SafeError("Aurora no confirmó el inicio de sesión.")
        logged_in = True
        receipt = rotate_and_save(face, aurora, token, aurora_password, resume=args.resume)
        print("LISTO: conexión guardada y comprobada. Activación y redirecciones todavía pendientes.")
        print(json.dumps(receipt, ensure_ascii=False))
    except (SafeError, getpass.GetPassWarning) as error:
        if isinstance(error, SafeError):
            print("DETENIDO: " + str(error))
        else:
            print("DETENIDO: no se puede ocultar la contraseña en esta terminal.")
        print("Si ya confirmaste ROTAR, continúa con --resume; no repitas una renovación.")
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nInterrumpido. Si ya confirmaste ROTAR, usa --resume para recuperar el guardado.")
        return 1
    except Exception:
        print("DETENIDO: error inesperado. No se muestra contenido privado. Si confirmaste ROTAR, usa --resume.")
        return 1
    finally:
        if logged_in:
            try:
                aurora.call("DELETE", "/api/aurora/auth")
            except SafeError:
                print("No se confirmó el cierre de la sesión temporal de Aurora; conserva su vencimiento normal.")
        face.cookies.clear()
        aurora.cookies.clear()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SafeError as error:
        print("DETENIDO: " + str(error))
        sys.exit(1)
