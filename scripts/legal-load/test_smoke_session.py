import unittest
import requests
from smoke_published import authenticated_session


class DownloadSessionTests(unittest.TestCase):
    def test_cookie_stays_with_aurora_and_not_storage_redirect(self):
        session = authenticated_session('https://aurora.example.test', {'__Host-aurora_session': 'synthetic'})
        own = session.prepare_request(requests.Request('GET', 'https://aurora.example.test/api/aurora/legal'))
        storage = session.prepare_request(requests.Request('GET', 'https://project.supabase.co/storage/v1/object/sign/legal-raw/original.pdf'))
        insecure = session.prepare_request(requests.Request('GET', 'http://aurora.example.test/api/aurora/legal'))
        self.assertIn('__Host-aurora_session=synthetic', own.headers['Cookie'])
        self.assertNotIn('Cookie', storage.headers)
        self.assertNotIn('Cookie', insecure.headers)

    def test_insecure_origin_is_rejected(self):
        with self.assertRaises(ValueError):
            authenticated_session('http://aurora.example.test', {})


if __name__ == '__main__':
    unittest.main()
