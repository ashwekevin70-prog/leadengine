# Conferences and seminars: our own video

Admin > Events runs online conferences, seminars and meeting rooms for pastors anywhere in the world.
Everything runs on our own server. Nothing goes through YouTube, Zoom or Facebook.

## The three kinds of event

| Kind | What pastors see | Needs the video server? |
| --- | --- | --- |
| Pre-recorded video, played as live | Your uploaded video, starting for everyone at the same moment, with live chat | No. Works today. |
| Live seminar | You (and guest speakers) on camera or sharing slides. Pastors watch and chat. You can let one pastor speak for a question. | Yes |
| Meeting room | Everyone can use camera and microphone (best up to about 100 people) | Yes |

Every event has:

- a public page to share: `https://join.kevinashwe.com/events/<name>`
- free registration with name, email, country and Church
- a personal join link for each person, emailed to them with reminders the day before and one hour before
- chat, and questions for the speaker
- attendance: who came live and for how long, and who watched the replay
- a replay, emailed to everyone registered once it is ready
- a list you can download for Excel

## What works now, on the current server

Pre-recorded events, replays, registration, emails, chat and attendance all work now.
Upload the video in Admin > Events > (your event) > Upload. MP4 works on every phone.

## Switching on live video (when the bigger server is ready)

Live video uses a free, open video server called LiveKit, which runs next to Lead Engine.

**Server size.** At least 4 CPU cores and 8 GB of memory. For large global conferences with recording, 8 cores and 16 GB.
Bandwidth matters more than anything: each pastor watching uses about 1 to 1.5 Mbps. 500 pastors watching at once is about 600 Mbps.
Choose a plan with plenty of monthly traffic.

**Steps (about 15 minutes):**

1. In your domain settings, add an **A record**: `video` pointing to the server's IP address (the same IP as `join`).
2. In Hostinger hPanel > VPS > Firewall (if you use it), allow: TCP 7881, UDP 7882, TCP 1935.
3. On the server, from the leadengine folder, run:

   ```
   bash scripts/video-setup.sh video.kevinashwe.com
   ```

   It makes its own private keys (saved in `.env`, never shown), starts the video server, the recorder and the OBS
   connection, connects `video.kevinashwe.com` to the front door, and restarts the app.
4. Open Admin > Events, create a test event that starts in a few minutes, register yourself on its public page,
   and open the studio. Press "Go live on camera". Open your personal link on your phone to see what pastors see.

After that, updates install by themselves as usual, and the video server is kept running.

## Running a live session

- **Studio** (Admin > Events > your event > Open the studio): go live on camera, share your screen for slides,
  start and stop recording, see who is in the room, let a pastor speak, and answer questions in the chat.
- **Guest speakers:** send them the speaker link from the event page. They type their name and join on camera.
  They cannot record or remove people. Make a new link after the event if you want to close it.
- **OBS (optional):** for a produced show, press "Create a stream key" in the studio and paste the server and key into
  OBS (Settings > Stream > Custom).
- **Recording:** press Start recording when you begin and Stop recording at the end. A minute or two later the video
  becomes the replay, and everyone registered gets the replay email. Recordings are kept in
  `/var/lib/leadengine/media/recordings` on the server.

## Settings (.env)

These are filled in by `scripts/video-setup.sh`. You do not need to type them.

| Setting | Meaning |
| --- | --- |
| `LIVEKIT_URL` | The address browsers connect to, for example `wss://video.kevinashwe.com` |
| `LIVEKIT_API_URL` | How the app reaches the video server inside the VPS (`http://leadengine-livekit:7880`) |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Private keys shared by the app and the video server |
| `HOST_NAME` | Optional. Your name in the room (default: Kevin Ashwe) |

## Files

- `src/events.js`: pages, registration, join room, chat, attendance, admin and studio
- `src/event-logic.js`: times, phases, calendar file, permissions and the email wording
- `src/event-mail.js`: reminders and replay emails (run by the worker)
- `public/events/room.js`: the browser side (video, chat, studio controls)
- `docker-compose.video.yml`, `deploy/video/*.yaml`, `deploy/caddy/video.caddy`, `scripts/video-setup.sh`: the video server
