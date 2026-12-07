---
# Required
title: "Encoding, Hashing and Encryption"
excerpt: "Encoding, hashing and encryption explained simply: what each one does, which one can be reversed, and which to use for passwords, tokens and private data."
order: 18
date: "2026-12-07"
tags:
  - "Security"
  - "Cryptography"
  - "Web Development"
  - "Backend"

author: "Tural Hajiyev"
locale: "en"
category: "Engineering"
---

## Encoding

Encoding is a technique to write the same data in a different format, so it can travel safely through a system that only accepts certain characters.

In encoding, there is no key and secret. Anyone who knows the format can reverse it. Encoding solves a **compatibility** problem, not a security problem.

> A good comparison is Morse code. It is not secret. It's just a way to send letter over a wire that can only carry beeps.

Encoding has multiple use cases.

### Base64: binary -> safe text

Some systems only handle plain text safely: JSON, URLs, email, HTML attributes. Raw binary data (an image, an encruption key) contains bytes that would break them.

The solution is to turn any bytes into just 64 safe characters: `A-Z a-z 0-9 + /` and `=` as padding.

> Base64 is not a good way to send files, because you hit body size limits easily. When file content is encoded with base64, the file gets ~30% bigger. For example, 10MB PDF becomes ~13 MB in JSON. It's more that limit of many systems.

Also we see Base64 in Data URLs (`<img src="data:image/png;base64,iVBORw0KGgo...">`), JWT tokens (each part is BASE64 encoded) and Basic Auth headers (`Authorization: Basic dXNlcjwdfkgfdl`)

### URL encoding

URLs use certain characters as structure: `?` starts the query, `&` separates parameters, `=` assigns values, `/` separates paths, and `#` starts the fragment. If content also contains these characters, browser will not be able to handle the URL properly.

Encoding helps here to present these characters in different format. For example, spaces becoem `%20`.

```javascript
url.searchParams.set("q", "tom & jerry");
url.toString(); // https://api.com/search?q=tom+%26+jerry
```

### HTML encoding (escaping)

In HTL, `<`, `>`, `&` and `"` have meaning. If you put user input into HTML without encoding it, the browser can run it as code. That attack is called **XSS (Cross-site scripting)**

```
User's name: <img src=x onerror="stealCookies()">
```

These characters should be encoded to different presentations. Example:

| Character | Encoded  |
| --------- | -------- |
| <         | `&lt;`   |
| >         | `&gt;`   |
| &         | `&amp;`  |
| "         | `&quot;` |
| '         | `&#39;`  |

> React, Vue, Angular and other frameworks escape automatically when you write `{userInput}`

> The escape hatches turn the protection of frameworks off: `dangerouslySetInnerHTML`, `v-html`, `[innerHTML]`. Sometimes it's required, and `DomPurify` and similar tools are required to sanitize the content first.

## Hashing

Hashing turns any data, of any size, into a short, fixed-size fingerprint.

```
SHA-256("hello")  → 2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
SHA-256("Hello")  → 185f8db32271fe25f561a6fc938b2e264306ec304eda518007d1764826381969
SHA-256(a 4 GB movie) → also 64 hex characters (32 bytes)
```

> A fingerprint is a good comparison. It identifies a person, but you can't rebuild the person from it.

Important parts:

- The same input always gives the same output, on any computer, in any language.
- SHA-256 always outputs 256 digits (64 hex characters), whether the input is 1 byte or 100GB.
- You can't compute the input from the has.
- Changing a single bit of the input changes the hash entirely. `hello` and `Hello` above look completely unreleated.

Well known attacks:

You can't reverse a hash, but you can try inputs until one matches:

```
Attacker has: 5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8
Tries: SHA256("123456")   ✗
       SHA256("qwerty")   ✗
       SHA256("password") ✓  ← found it!
```

- Brute force / dictionary attack: try millions of common values per second.
- Rainbow tables: huge precomputed lists of "hash -> original" for common inputs.

> MD5 and SHA-1 have already been broken. Use SHA-256 instead.

### Use cases

In frontend, the most common way hasing is used is cache busting. Build tools name files by a hash of their content:

```
main.3f9a1c7e.js
```

If the content changes, the hash changes and the name changes, so the browser downloads the new file. If nothing changes, the name stays the same, and the browser can cache the file for a year.

The same apply for CDN. It's called **Subresource Integrity (SRI):

```
<script src="https://cdn.example.com/lib.js"
        integrity="sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC"
        crossorigin="anonymous"></script>
```

Another use case is `Etag / caching`. The server sends `ETag: "a1b2c3"` (often a hash). The browser asks "has it changes?" with `IF-None-Match`, and the server answers `304 Not Modified` without sending the body again.

Other use caes:

- File integrity and deduplication
  - Check that a download or upload arrived intact by comparing hashes
  - Before uploading, send the has. If the server says "I already have this file", skip the upload.
  - Resumable uploads check chunks by hash.

> Storing hashed password is not secure, because identical passwords give identical hashes. If 10.000 users have `password123`, they all have the same hash. If one is cracked, means all have been cracked. Instead, modern technique is to add unique random data (salt) for each user before hashing. The salt is tored next to the has in the database.

> SHA-256 outputs 256 bits. Each bit is either `0` or `1`. It means 2^256 guesses required to break SHA, which is impossible. SHA uses 64 characters, means each character has 4 bits.

## Encrpytion

Encryption scrambles data so that only someone with the right key can turn it back into the original.

```
plaintext   +  key  →  [encrypt]  →  ciphertext

ciphertext  +  key  →  [decrypt]  →  plaintext
```

> The algorithms (AES, RSA) are public. Everyone knows exactly how they work. Security comes only from keeping the key secret. This is called Kerckhoffs's principle. So "my own secret algorithm" is never safer than a public one; it's almost always weaker.

In Symmetric encryption, one key is used for both directions. It works like a h ouse key. The same key locks and unlocks. The main problem with symmetric encryption is, somehow both sides need to agree on the key, and to do that they need to send it over the internet, an attacker can grab it.

In asymmetric encryption, there are 2 kys: public key + private key

Everyone generates a key pair:

- Public key: you share it with the whole world.
- Private key: it never leaves your device.

```
Lock with PUBLIC   →  unlock with PRIVATE
Lock with PRIVATE  →  unlock with PUBLIC
```

```
A's public key    → A publishes it everywhere (website, server, anyone can have it)
A's private key   → A keeps it, never sends it to anyone
```

Alice sends Bob a secret:

```
1. Alice gets Bob's PUBLIC key     (it's public, so that's easy)
2. Alice encrypts:   "hi Bob" + Bob's public key →  "x9#Kq..."
3. Alice sends "x9#Kq..." over the internet
4. Bob decrypts:     "x9#Kq..." + Bob's private key →  "hi Bob"
```

Bob replies to Alice:

```
Bob encrypts:   "hi Alice" + Alice's  →  ciphertext
Alice decrypts: ciphertext + Alice's  →  "hi Alice"
```

The concept also can be used for signature. For example, the goal is proof of who sent it.

```bash
1. Alice signs:   hash("pay $10") + Alice's PRIVATE key   →  signature
2. Alice sends:   "pay $10"  +  signature        (the message is NOT hidden)
3. Bob verifies:  message + signature + Alice's PUBLIC key
```

## HMAC

It's popular with WebHooks. Both sides share one secret key (agreed in advance):

```
Alice:
1. message = "pay $10"
2. tag = HMAC(secret, message)     → "a8f3e1..."
3. sends:  "pay $10"  +  "a8f3e1..."     (message is plain text!)

Bob:
4. receives "pay $10" + "a8f3e1..."
5. computes HMAC(secret, "pay $10") himself  → "a8f3e1..."
6. compares: same ? authentic : tampered
```
