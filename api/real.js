/* See it for real: redraws a visitor's photo with the chosen haircut.
   Runs on the server so the fal.ai key (FAL_KEY) is never sent to the browser.
   The words sent to the AI are built here from a fixed list, so this cannot be
   used to make any other kind of picture. */

const STYLES = {
  bald: 'a completely bald, clean shaved head: no hair at all on the scalp, smooth skin with a soft even shine',
  buzz: 'a buzz cut: very short hair clipped to one even length all over the head, about 3 millimetres, scalp faintly visible',
  waves: '360 waves: very short hair brushed flat to the scalp in deep, glossy ripples that circle the whole head from the crown outward',
  crop: 'a French crop: short textured hair on top combed forward into a blunt, straight fringe that sits high on the forehead',
  hightop: 'a high top fade (box cut): tightly coiled hair standing straight up in a tall rectangular block, with a perfectly flat top and crisp square corners',
  afro: 'an afro: a full, round, evenly picked-out ball of tight coils standing out the same distance all around the head',
  frohawk: 'a frohawk: one wide strip of tall, tight afro curls running down the middle of the head from the forehead to the neck, with the sides cut very short',
  curls: 'a curly top: defined, springy, glossy curls piled loosely on top of the head',
  slick: 'a slick back: straight hair combed straight back from the forehead, flat to the head, with a low shine',
  part: 'a side part: short neat hair combed over to one side from a thin, straight, razor-cut part line',
  spikes: 'a messy quiff: textured hair pushed up and back at the front with loose, choppy, separated pieces',
  twists: 'two-strand twists: the whole head sectioned into neat square parts, each section twisted into a rope of two strands, roots laid flat, the twists hanging down',
  twisthawk: 'a twist mohawk: two-strand twists only on a centre strip from the forehead to the neck, with the sides cut very short',
  twisttail: 'two-strand twists with neat square parts, all pulled up and tied into one high ponytail on the crown, the ends falling from the tie',
  locs: 'dreadlocks (locs): neat, mature, rope-like locs with clean parts and laid roots, hanging down around the face and ears',
  locbun: 'a loc bun: neat locs with clean parts all pulled up and wrapped into one tidy round bun on the crown',
  loctail: 'a loc ponytail: neat locs with clean parts all pulled back and tied into one low ponytail at the back of the head',
  box: 'box braids: the whole head sectioned into clean square parts, each section a smooth three-strand braid hanging straight down',
  cornrows: 'straight-back cornrows: eight to ten neat, raised braids lying flat against the scalp, running in straight lines from the front hairline to the neck with clean scalp lines between them',
  boxtail: 'box braids with clean square parts, all gathered up and tied into one high ponytail on the crown',
};
const SIDES = {
  Full: 'natural full sides with no fade',
  'Low taper': 'a low taper at the temples and neck',
  'High taper': 'a high taper at the temples and neck',
  Low: 'a low skin fade on the sides',
  Mid: 'a mid skin fade on the sides',
  High: 'a high skin fade on the sides',
  Drop: 'a drop fade that curves down behind the ear',
  Burst: 'a burst fade around the ear',
};
const LENGTHS = { Short: 'short', Medium: 'medium-length', Long: 'long', 'Extra long': 'extra long' };
const SIZES = { Small: 'thin', Medium: 'medium-thickness', Jumbo: 'thick jumbo' };
const COLORS = {
  'Jet black': 'jet black', 'Dark brown': 'dark brown', Chestnut: 'chestnut brown', Copper: 'copper', Honey: 'honey blonde', Blonde: 'blonde',
  Platinum: 'platinum blonde', Silver: 'silver grey', 'Cherry red': 'cherry red', 'Electric blue': 'electric blue', Purple: 'purple', Green: 'green',
};
const ENDS = { 'Gold cuffs': 'small gold cuffs', 'Wood beads': 'wooden beads', 'White beads': 'white beads', 'Red beads': 'red beads' };
const SHAPES = ['9:16', '2:3', '3:4', '1:1', '4:3', '3:2', '16:9'];
const pick = (table, v) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v) ? table[v] : null);

/* Only the hair on the head is ever changed. The beard choice in the Mirror is not sent to the AI:
   the face, and any beard on it, stay exactly as they are in the photo. */
const words = b => {
  const style = pick(STYLES, b.style); if (!style) return null;
  const bald = b.style === 'bald', hair = [style], len = pick(LENGTHS, b.length), size = pick(SIZES, b.size), side = pick(SIDES, b.side), color = pick(COLORS, b.color), tips = pick(COLORS, b.tips), ends = pick(ENDS, b.ends);
  if (len) hair.push(len + ' in length'); if (size) hair.push(size + ' strands'); if (side) hair.push(side);
  if (color && !bald) hair.push('hair colour ' + color + (tips ? ' with ' + tips + ' tips' : ''));
  if (ends) hair.push(ends + ' on the ends');
  return 'Edit this photo: replace only the hair on the top, sides and back of this person\'s head with a new hairstyle. Change nothing else. '
    + 'The new hairstyle is ' + hair.join('; ') + '. '
    + 'Match this description exactly, so anyone would name the style at a glance: the right shape, length, thickness, parting and colour. Remove the old hairstyle completely so none of it shows. '
    + (bald ? '' : 'It is a fresh barbershop cut: a sharp, straight line-up across the forehead and at the temples and clean edges around the ears' + (side && b.side !== 'Full' ? ', with the fade blended smoothly into the skin' : '') + '. ')
    + 'Everything that is not head hair must stay identical to the original photo: the face and every facial feature, the eyebrows, any beard, mustache or stubble (do not add, remove, trim or recolour facial hair), skin tone, expression, ears, neck, body, clothes, glasses, jewellery, background, lighting, camera angle and framing. '
    + 'Do not add anything else' + (ends ? ' apart from the ' + ends : '') + ': no hat, no headband, no extra accessories, no makeup, no text. Photorealistic, real hair texture with natural strands and shadows, matching the light in the photo.';
};

/* a soft limit per visitor per day. It resets when the server restarts, so the prepaid fal balance is the real cap. */
const LIMIT = Math.max(1, Number(process.env.REAL_DAILY_LIMIT) || 3), seen = new Map();
const over = ip => { const day = new Date().toISOString().slice(0, 10), s = seen.get(ip); return !!s && s.day === day && s.n >= LIMIT };
const count = ip => { const day = new Date().toISOString().slice(0, 10), s = seen.get(ip); if (seen.size > 5000) seen.clear(); seen.set(ip, { day, n: s && s.day === day ? s.n + 1 : 1 }) };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'off' });
  const key = process.env.FAL_KEY; if (!key) return res.status(501).json({ error: 'off' });

  // only this site's own pages may ask
  try { const host = req.headers['x-forwarded-host'] || req.headers.host; if (!req.headers.origin || new URL(req.headers.origin).host !== host) return res.status(403).json({ error: 'fail' }) } catch { return res.status(403).json({ error: 'fail' }) }

  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b) } catch { b = null } }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'fail' });
  const image = b.image; if (typeof image !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image)) return res.status(400).json({ error: 'fail' });
  if (image.length > 3500000) return res.status(413).json({ error: 'big' });
  const prompt = words(b); if (!prompt) return res.status(400).json({ error: 'fail' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
  if (over(ip)) return res.status(429).json({ error: 'limit' });

  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 50000);
  try {
    const r = await fetch('https://fal.run/fal-ai/flux-pro/kontext', {
      method: 'POST', signal: stop.signal,
      headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json' },
      // sync_mode sends the picture straight back and keeps it out of the fal request history
      body: JSON.stringify({ prompt, image_url: image, ...(SHAPES.includes(b.shape) ? { aspect_ratio: b.shape } : {}), num_images: 1, output_format: 'jpeg', guidance_scale: 3.5, safety_tolerance: '2', sync_mode: true }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      console.error('fal', r.status, JSON.stringify(j).slice(0, 400));
      const text = JSON.stringify(j || '').toLowerCase();
      if (r.status === 401) return res.status(502).json({ error: 'key' });
      if (r.status === 402 || r.status === 403 || /balance|credit|exhaust|locked/.test(text)) return res.status(502).json({ error: 'funds' });
      return res.status(502).json({ error: 'fail' });
    }
    const url = j && j.images && j.images[0] && j.images[0].url;
    if (j && Array.isArray(j.has_nsfw_concepts) && j.has_nsfw_concepts[0]) return res.status(422).json({ error: 'blocked' });
    if (typeof url !== 'string' || !/^(data:image\/|https:\/\/)/.test(url)) return res.status(502).json({ error: 'fail' });
    count(ip);
    return res.status(200).json({ image: url });
  } catch (e) {
    console.error('fal', e && e.name);
    return res.status(504).json({ error: 'fail' });
  } finally { clearTimeout(timer) }
};
