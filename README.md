# Wedding Invitation — Augiela & Gio Anthony

Coastal-chic wedding invitation with a prenup gallery, attire guide, interactive RSVP, and an admin dashboard. The guest page is a quiet cream field with a cinematic envelope opening and slow, editorial motion.

**Palette:** ocean deep `#0D2B45` · teal `#1E5A6E` · seafoam `#6BA7A0` · sky `#B7D4E6` · sand `#DCC8AA`

**Type:** Cormorant Garamond for names and headings, Source Sans 3 for body and forms.

**Background:** a continuous stitched torn-paper scroll (`img/bg/torn-stitched-scroll.webp`) behind translucent content panels, with the coastal palette above.

## Quick Start

```bash
npm install
npm run dev
```

- Invitation: [http://127.0.0.1:4317](http://127.0.0.1:4317)
- Gallery (prenup line and guest album on one page): [http://127.0.0.1:4317/#gallery](http://127.0.0.1:4317/#gallery)
- Attire guide (expandable on home): [http://127.0.0.1:4317/#attire](http://127.0.0.1:4317/#attire)
- Admin: [http://127.0.0.1:4317/admin/](http://127.0.0.1:4317/admin/)

The start command keeps Node’s memory small enough for Render’s 512 MB plan. Photos are resized before they are stored, videos are prepared one at a time on a single thread, and album downloads are streamed instead of loaded all at once.

Each RSVP is copied to a `rsvps.json` file in the Google Drive folder “Wedding records” as soon as it is saved, along with a full site backup. A restart that empties the disk loads those files back before the site opens. Photos and GIFs uploaded from Admin are copied to the Google Drive folder “Wedding uploads” when Drive is connected, and a missing file is put back from that folder. The Drive connection itself lives on that disk, so in Render add `GOOGLE_REFRESH_TOKEN` (Admin → Guest album → Copy restart key) and keep `ADMIN_PASSWORD` set there too. After that, a restart signs in to Drive on its own and brings the RSVPs and uploaded photos back.

### Admin login

The login page does not show a password. Sign in with the password you chose. **Forgot password?** emails a reset link to `gomez.wed2027@gmail.com`. The link expires in one hour. After eight wrong tries, sign-in pauses for fifteen minutes.

Set `ADMIN_PASSWORD` **before** the first launch (before `data/admin.json` exists) if you want a password of your own:

```bash
ADMIN_PASSWORD='your-secure-password' npm run dev
```

## Gallery photos & short videos (Google Drive)

The prenup gallery lives on the home page as a sideways-scrolling strip of photos and short videos. Manage it in **Admin → Gallery** (upload, caption, type, update, delete).

On Render Free, a file that lives only on the server disk can disappear. When Google Drive is connected, a computer upload is copied to the “Wedding uploads” folder and restored if the disk is cleared. A Drive link still works too:

1. Upload a photo or short video to Google Drive
2. Share → **Anyone with the link**
3. Copy link
4. Paste into Admin → Gallery, choose **Photo** or **Short video**, and save

Drive files stay permanent. If Render redeploys and clears `data/gallery.json`, just re-add the same Drive links (or commit an updated `data/gallery.json` to GitHub).

## Guest album

Guests post their own photos from the celebration on the home **Gallery** page, under **Guest album**. Guest sharing accepts photos only. iPhone photos, including HEIC, can be chosen in the photo picker while another device is uploading or downloading. The server turns those photos into the same 3200-pixel JPEG. There is one album. Photos are saved with a longest side of 3200 pixels as a JPEG at quality 90. A photo that is already that size and orientation is kept as uploaded. The album is three rows that slide sideways. Sharer names are hidden on the public album and on guest downloads. Anyone can leave a heart or a haha, and download one file, a selection, or the whole album. The full-size Download button shows progress.

The public album reads Google Drive about once a minute, so photos appear even after a fresh deploy. In **Admin → Overview → Backup**, download a JSON file of the invitation text, gallery, guest list, RSVPs, and album list. Upload that file to put them back after a crash. Photos and videos stay in Google Drive. When Drive is connected, the same backup is saved in the private **Wedding records** folder whenever something changes, and **Restore from Google Drive** loads it. A starter copy ships as `data/default-wedding-backup.json`. If the invitation, gallery, guest list, RSVPs, or album list is missing, the site fills it from that file.

In **Admin → Guest album**, **Open for guests** turns the public album and guest sharing on or off. While it is closed, guests cannot see the photos, share, or use the table QR page. If it is still closed on the wedding day, it opens on its own. You can open it early, or turn automatic opening off. The same section can connect Google Drive, search, view a photo or video, select and delete, or download a ZIP. Connecting, reconnecting, or pressing Refresh reads the files already in Drive. A new share also emails `gomez.wed2027@gmail.com`.

Guests can also open a short upload page at `/share`. **Admin → Guest album** shows a QR code for that page, and `/share-card` is the printable table card. On the live site the code points at `https://wedding-invitation-gomez-2027.onrender.com/share`.

### Connect Google Drive

1. In Google Cloud, create a project and enable the **Google Drive API**.
2. Configure the OAuth consent screen as **External** and **Testing**, and add the Gmail address that owns the Drive.
3. Create an OAuth client of type **Web application**.
4. Add this redirect URI (use the real site address): `https://YOUR-SITE/api/admin/drive/callback`
5. Save the client id and client secret as the app secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
6. Open **Admin → Guest album** and choose **Connect Google Drive**. Pick the Google account, and if Google warns that the app is unverified, continue to allow access.

New guest photos and films then land in a Drive folder named **Augiela & Gio — Guest album**. Until Drive is connected, guests see a message and the photo is not stored on the server.

## Our Story photos (Google Drive)

Same Drive method works for **Admin → Details → timeline years**:

1. Upload each year’s photo to Google Drive and share **Anyone with the link**
2. Open Admin → **Details**
3. For each year (2018, 2020, …), paste the Drive link into **Photo (Google Drive link or image URL)**
4. Click **Save Details**

The server converts Drive share links to viewable image URLs automatically. An uploaded GIF or photo is kept in Google Drive when Drive is connected, so a restart can put that file back. A story GIF is also turned into a small looping clip so phones can play it. That clip starts on its own when Our Story is opened, and it keeps looping. The invitation page also carries the saved note under the envelope, so guests see that wording immediately.

## Attire photos (Google Drive)

Same Drive method for **Admin → Details → Attire photos**:

1. Upload bride, groom, party, and guest inspiration photos to Google Drive
2. Share each as **Anyone with the link**
3. Paste each link into the matching attire photo field
4. Click **Save Details**

Drive links are proxied by the site so they display reliably (Google’s share URLs often fail as direct image sources).

## RSVP emails

Guest RSVPs are emailed to **gomez.wed2027@gmail.com** via [FormSubmit](https://formsubmit.co).

**First-time setup:** After the first RSVP is submitted, FormSubmit sends an activation link to that inbox. Open the email and click **Confirm** once. After that, every RSVP arrives automatically.

Override the destination email if needed:

```bash
RSVP_EMAIL='your@email.com' npm run dev
```

## Admin features

- **Edit details** — names, date, story timeline, venues, and copy
- **Guest list** — invited names with category, table number, and seat allocation (1–10); download or upload an Excel file to update the list; RSVP guests search by a few letters, choose their full name, and see their category (table numbers stay in admin only)
- **RSVP monitor** — live count of guest-list names that have replied versus those still waiting
- **Gallery** — upload, caption, update, and delete prenup photos and short videos shown in the home-page scroll gallery
- **RSVPs** — track attending/declined, party size, companions, filter, delete, export CSV

## Pages

| Page | Purpose |
|------|---------|
| `index.html` | Invitation with countdown, story, scrollable photo/video gallery, venues, expandable attire guide, RSVP |
| `admin/` | Password-protected dashboard |

## Data

- `data/content.json` — editable invitation content
- `data/gallery.json` — gallery metadata
- `data/rsvps.json` — guest responses (created as guests RSVP)
- `uploads/` — photos uploaded from the admin dashboard. When Google Drive is connected, those files are also kept in the Drive folder “Wedding uploads”.

## Tech

- Express API + static pages
- Cormorant Garamond and Source Sans 3
- Local JSON storage (no database required)
