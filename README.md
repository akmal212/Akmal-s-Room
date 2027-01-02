# Akmal's Room

A web dashboard for controlling the devices in my room: lights, LED strip, fan, air conditioner, window sensor, power meter, and Wake-on-LAN for computers. The devices are ESP32 and ESP8266 boards, and the browser talks to them over MQTT.

Built with Next.js, React, and TypeScript. It works on phones and desktops.

## Features

| Page | What it does |
|---|---|
| Home | Weather, device tiles, all on / all off, recent activity |
| Weather | 24-hour and 7-day forecast, temperature and rain charts, UV, wind, sunrise and sunset (open it from the weather card) |
| Light | Two relays, a dimmer, and daily on/off times |
| LED Strip | Color, brightness, animation effects, and weekly schedules |
| Fan | On/off, running time, and where the last change came from |
| AC | Midea (COOLIX) IR remote: modes, fan speed, temperature, swing, sleep, turbo, timers |
| Computers | Network scan, ping, and Wake-on-LAN |
| Window | Open/closed state, distance threshold, and calibration |
| Power | Live gauges with adjustable limits, power and energy history (1 hour to 30 days), cost in rupiah, energy counter reset, and history deletion |
| Settings | Theme, names, logo, weather city, MQTT broker, and device IDs |

There is also a **demo mode** with simulated devices, so you can try everything without any hardware.

## Run it

You need Node.js 20.9 or newer.

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000, then either turn on demo mode or add your device IDs in **Settings**.

## How it works

```
Browser  <--  MQTT over WebSocket  -->  Broker  <--  MQTT  -->  ESP32 / ESP8266
```

- Every page is static, and the browser connects to the broker directly. Small API routes handle sign-in, logo uploads, the power history and its price settings, and the scheduled reboot.
- Settings and device IDs are stored in the browser (`localStorage`).
- Topics follow the pattern `home/<deviceID>/...`.
- IR is one-way, so the AC state shown is tracked from the commands that were sent or received, not reported by the AC.

## Deploy to Vercel

Import the repository and set **Root Directory** to `web`. Then add these environment variables and redeploy:

| Variable | Value |
|---|---|
| `APP_USERNAME`, `APP_PASSWORD` | The single account that can sign in |
| `AUTH_SECRET` | A random string of at least 16 characters, used to sign the session cookie |
| `DEVICES` | `lamp:<id>,fan:<id>,ir:<id>,window:<id>,power:<id>` |
| `SHEETS_URL`, `SHEETS_KEY` | Optional. Apps Script web app URL and its key, for the power history |
| `CRON_SECRET` | Optional. A random string of at least 16 characters, for the scheduled reboot |
| `PRINT_URL`, `PRINT_KEY` | Optional. Address of the home print server and a random string of at least 16 characters shared with it |

For logo uploads and the power price settings, create a **public** Vercel Blob store and connect it to the project. Without `APP_PASSWORD` there is no sign-in screen.

### Scheduled reboot

`GET /api/reboot` with the header `Authorization: Bearer <CRON_SECRET>` restarts every online device. It skips the fan while it is running and the AC while a timer is set. Call it once a day from a scheduler such as cron-job.org.

### Printing

**Print** in the menu opens `<PRINT_URL>/print`, a page served by a separate home server (not part of this repository). The link carries `?ticket=<expires>.<hours>.<signature>&back=<this site>`: `expires` is in milliseconds, `hours` is how long the print page stays signed in, and `signature` is the base64url HMAC-SHA256 of `"print\n<expires>\n<hours>\n<back>"` with `PRINT_KEY`. The server must reject a missing, wrong or expired ticket.

The site reads the server status and the test print schedule from `<PRINT_URL>/print/admin`, sending `x-print-auth: <expires>.<HMAC of "admin\n<expires>">`.

**Printer settings** (in Settings, signed in) needs the Blob store. Turning **Require password** off lets anyone with the link print, without signing in. Devices, device IDs and settings still need the password.

### Firmware updates

**Update firmware** on a device page asks the device to open its own update page on the local network for 10 minutes. Upload the `.bin` file there. This needs firmware that supports the `/ota` command.

## Security

The default broker is the public EMQX broker, which has no login. **A device ID is the only thing protecting a device**, so keep the IDs private:

- Never commit them. `.env*` files are ignored by Git.
- `DEVICES` is sent to the browser only after sign-in. Use a long password, because failed attempts are only slowed down, not blocked.
- Anyone who already knows a device ID can still control that device through the public broker.

The device firmware is not included in this repository.
