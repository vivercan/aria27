import { NextRequest, NextResponse } from "next/server";
import Imap from "imap";
import { simpleParser } from "mailparser";
import { getZohoCreds } from "../_zoho-creds";
import { checkRateLimit, getClientIdentifier, rateLimitResponse, RATE_LIMITS } from "@/lib/rate-limit";

interface ParsedEmailContent {
  body: string;
  html: string;
}

export async function POST(req: NextRequest) {
  try {
    const rl = checkRateLimit(getClientIdentifier(req), { key: "mail:fetch", ...RATE_LIMITS.WRITE });
    if (!rl.allowed) return rateLimitResponse(rl);

    const { uid, folder = "INBOX" } = await req.json().catch(() => ({}));
    const creds = await getZohoCreds(req);
    if (!creds) {
      return NextResponse.json({ error: "Sesión de correo no activa" }, { status: 401 });
    }
    const { email, password } = creds;
    if (!uid) {
      return NextResponse.json({ error: "uid requerido" }, { status: 400 });
    }

    const emailContent = await new Promise<ParsedEmailContent>((resolve, reject) => {
      const imap = new Imap({
        user: email,
        password: password,
        host: "imappro.zoho.com",
        port: 993,
        tls: true,
        tlsOptions: { rejectUnauthorized: true }, // FIX seguridad: unificar TLS strict (antes false = MITM risk)
        connTimeout: 15000,
        authTimeout: 15000,
      });

      imap.once("ready", () => {
        imap.openBox(folder, true, (err: unknown) => {
          if (err) { imap.end(); reject(err); return; }

          const f = imap.fetch([uid], { bodies: "" });
          let buffer = Buffer.alloc(0);

          f.on("message", (message) => {
            message.on("body", (stream) => {
              stream.on("data", (chunk: Buffer) => {
                buffer = Buffer.concat([buffer, chunk]);
              });
            });

            message.once("end", async () => {
              try {
                const parsed = await simpleParser(buffer);
                resolve({
                  body: parsed.text || "",
                  html: parsed.html || "",
                });
              } catch {
                resolve({ body: "", html: "" });
              }
              imap.end();
            });
          });

          f.once("error", (fetchErr: Error) => {
            imap.end();
            reject(fetchErr);
          });
        });
      });

      imap.once("error", (err: Error) => reject(err));
      imap.connect();
    });

    return NextResponse.json(emailContent);
  } catch (error: unknown) {
    return NextResponse.json({ error: (error as {message?: string})?.message || "Unknown error" }, { status: 500 });
  }
}
