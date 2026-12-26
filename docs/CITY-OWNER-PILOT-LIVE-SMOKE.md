# Official owner pilot release smoke

Exact production deployment c9b7bfab validated by Vercel alias lookup after owner-pilot rollout. All 13 anonymous/public routes matched expected behavior. No credentials, real member access or mutation. Actual authorized owner experience still requires owner login. This is not approval to replace the public member-area default.

```json
{
  "deployment": {
    "aliasDeployment": "dpl_4VcLQLUyJcXsy95Y5VxLyCWqvUeW",
    "url": "manasik-haji-71zp6n8oa-jualdigital.vercel.app",
    "id": "dpl_4VcLQLUyJcXsy95Y5VxLyCWqvUeW",
    "state": "READY",
    "target": "production",
    "sha": "c9b7bfab2f7fc6075d72eefce9823b85ca2205c9",
    "aliases": [
      "hajji.digital",
      "autojualan.biz.id",
      "hajidigital.vercel.app",
      "www.hajji.digital",
      "manasik-haji-jualdigital.vercel.app"
    ]
  },
  "routes": [
    {
      "p": "/",
      "status": 200,
      "title": "AUTOJUALAN",
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/lp2",
      "status": 200,
      "title": "AUTOJUALAN",
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/kulwa",
      "status": 200,
      "title": "Cara Membangun Kolam Uang | Kuliah WhatsApp VOL. 02 · AUTOJUALAN",
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/admin",
      "status": 200,
      "title": "Superadmin — AUTOJUALAN",
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/member-area",
      "status": 200,
      "title": "Akses Member — AUTOJUALAN",
      "city": false,
      "access": true,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/member-area?access=1",
      "status": 200,
      "title": "Akses Member — AUTOJUALAN",
      "city": false,
      "access": true,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/member-area?mode=praktis",
      "status": 200,
      "title": "Akses Member — AUTOJUALAN",
      "city": false,
      "access": true,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/member-area?uji-kota=1",
      "status": 404,
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/plain;charset=UTF-8"
    },
    {
      "p": "/member-area?uji-kota=1&access=1",
      "status": 200,
      "title": "Akses Member — AUTOJUALAN",
      "city": false,
      "access": true,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/member-city.html",
      "status": 200,
      "title": "AUTOJUALAN",
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/html; charset=utf-8"
    },
    {
      "p": "/autojualan",
      "status": 410,
      "city": false,
      "access": false,
      "api": null,
      "cache": "private, no-store, max-age=0",
      "contentType": "text/plain; charset=utf-8"
    },
    {
      "p": "/api/registration",
      "status": 200,
      "city": false,
      "access": false,
      "api": {
        "registration": null
      },
      "cache": "no-store",
      "contentType": "application/json; charset=utf-8"
    },
    {
      "p": "/api/city-test/access",
      "status": 404,
      "city": false,
      "access": false,
      "api": {
        "allowed": false
      },
      "cache": "private, no-store, max-age=0",
      "contentType": "application/json; charset=utf-8"
    }
  ]
}
```
