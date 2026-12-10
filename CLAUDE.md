# Notes for Claude

- Before writing any email, newsletter, blog article, ad or sales copy that mentions Kevin's
  Efficient Church Structure and System Bundle, read docs/bundle-contents.md. Name files exactly as listed there.
- The bundle is Kevin's main product. His other products (https://kevinashwe.selar.com/) are introduced
  later: do not promote them until he says so. See the end of docs/bundle-contents.md.
- Kevin's writing style: src/writing-style.js. Start "Beloved {{FirstName}},". Sign off:
  "Blessings," then "Kevin Ashwe" then "The School of the Local Church". Plain, short sentences.
  "Church" with a capital C. Never use em dashes or en dashes.
- The follow-up emails live in src/sequence-v2.js. Kevin edits the live copies in Admin > Drip sequence:
  never overwrite an email he edited (changes go through fingerprint-checked updates in src/sequence-upgrade.js).
- Conferences and seminars (Admin > Events) are explained in docs/video-server.md. Live video runs on our own
  LiveKit server (not YouTube or Zoom); it is switched on with scripts/video-setup.sh once the bigger server exists.
- The store (/store, Admin > Store) is in src/store.js and src/store-logic.js, explained in docs/store.md. Paystack
  checkout; payments for store orders arrive on /webhook/purchase with references starting ord_ and are fulfilled once.
