const $ = id => document.getElementById(id);
const KEY = 'keyexchange-history';
const TEXT = [
  'A dan B menyepakati parameter publik p dan g.',
  'Masing-masing memilih private key (a dan b) dan merahasiakannya.',
  'Menghitung public key: A = g^a mod p, B = g^b mod p.',
  'Public key A dan B dipertukarkan lewat jaringan publik.',
  'Menghitung shared secret: KA = B^a mod p, KB = A^b mod p.',
  'Membandingkan KA dengan KB.'
];
let timers = [], result = null;

// Square-and-multiply
function modPow(base, exp, mod) {
  let r = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) r = r * base % mod;
    base = base * base % mod;
    exp >>= 1n;
  }
  return r;
}

// Miller-Rabin, pasti akurat untuk bilangan hingga 20 digit
function isPrime(n) {
  const bases = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
  if (n < 2n) return false;
  for (const q of bases) if (n % q === 0n) return n === q;
  let d = n - 1n, s = 0;
  while (!(d & 1n)) { d >>= 1n; s++; }
  return bases.every(a => {
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) return true;
    for (let i = 1; i < s; i++) {
      x = x * x % n;
      if (x === n - 1n) return true;
    }
    return false;
  });
}

// null jika p terlalu besar untuk diperiksa cepat
function isPrimitiveRoot(g, p) {
  if (p > 10n ** 12n) return null;
  let n = p - 1n;
  for (let f = 2n; f * f <= n; f++) {
    if (n % f) continue;
    if (modPow(g, (p - 1n) / f, p) === 1n) return false;
    while (n % f === 0n) n /= f;
  }
  return n === 1n || modPow(g, (p - 1n) / n, p) !== 1n;
}

function read(id, name) {
  const v = $(id).value.trim();
  if (!/^\d{1,20}$/.test(v)) throw Error(`${name} harus diisi bilangan bulat positif (maksimal 20 digit).`);
  return BigInt(v);
}

function inputs() {
  const p = read('p', 'p'), g = read('g', 'g'), a = read('a', 'Private key A'), b = read('b', 'Private key B');
  if (p < 5n || !isPrime(p)) throw Error('p harus bilangan prima, minimal 5.');
  if (g < 2n || g > p - 2n) throw Error(`g harus di antara 2 dan ${p - 2n}.`);
  for (const k of [a, b]) if (k < 1n || k > p - 2n) throw Error(`Private key harus di antara 1 dan ${p - 2n}.`);
  return { p, g, a, b };
}

function setStep(i) {
  [...$('steps').children].forEach((li, n) => li.classList.toggle('on', n <= i));
}

function clearResult() {
  timers.forEach(clearTimeout);
  result = null;
  setStep(-1);
  ['rA', 'rB', 'kA', 'kB'].forEach(id => $(id).textContent = '-');
  $('vizA').textContent = $('vizB').textContent = '?';
  ['sendA', 'sendB'].forEach(id => $(id).classList.remove('go'));
  $('verdict').textContent = 'Jalankan simulasi untuk melihat hasil.';
  $('verdict').className = '';
  $('status').textContent = 'Belum dijalankan';
  $('copy').disabled = true;
  $('error').textContent = '';
  $('summary').textContent = `p = ${$('p').value}, g = ${$('g').value}`;
}

function run(e) {
  e.preventDefault();
  clearResult();
  let v;
  try { v = inputs(); } catch (err) { $('error').textContent = err.message; return; }
  const { p, g, a, b } = v;
  const A = modPow(g, a, p), B = modPow(g, b, p);
  const KA = modPow(B, a, p), KB = modPow(A, b, p);
  const root = isPrimitiveRoot(g, p);
  $('status').textContent = 'Berjalan...';
  const actions = [
    () => {}, () => {},
    () => { $('vizA').textContent = $('rA').textContent = A; $('vizB').textContent = $('rB').textContent = B; },
    () => { $('sendA').textContent = `A = ${A}`; $('sendB').textContent = `B = ${B}`; $('sendA').classList.add('go'); $('sendB').classList.add('go'); },
    () => { $('kA').textContent = KA; $('kB').textContent = KB; },
    () => {
      const ok = KA === KB;
      $('verdict').textContent = ok ? `Berhasil: kedua pihak memperoleh shared secret ${KA}.` : 'Gagal: shared secret berbeda. Periksa parameter.';
      if (root === false) $('verdict').textContent += ' Catatan: g bukan akar primitif dari p, sehingga variasi public key lebih sedikit.';
      $('verdict').className = ok ? 'ok' : 'bad';
      $('status').textContent = ok ? 'Berhasil' : 'Gagal';
      result = `p=${p}, g=${g}\nPublic key A=${A}\nPublic key B=${B}\nShared secret A=${KA}\nShared secret B=${KB}\nStatus: ${ok ? 'Sama' : 'Berbeda'}`;
      $('copy').disabled = false;
      save({ date: new Date().toLocaleString('id-ID'), p: `${p}`, g: `${g}`, A: `${A}`, B: `${B}`, status: ok ? 'Berhasil' : 'Gagal' });
    }
  ];
  actions.forEach((act, i) => timers.push(setTimeout(() => { setStep(i); act(); }, i * 700)));
}

// Riwayat hanya berisi nilai publik, tanpa private key
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(d) ? d : []; }
  catch { return []; }
}
function save(row) {
  try { localStorage.setItem(KEY, JSON.stringify([row, ...load()].slice(0, 5))); } catch {}
  render();
}
function render() {
  const rows = load();
  $('history').replaceChildren(...rows.map(r => {
    const tr = document.createElement('tr');
    [r.date, r.p, r.g, r.A, r.B, r.status].forEach(x => tr.insertCell().textContent = x);
    return tr;
  }));
  if (!rows.length) $('history').innerHTML = '<tr><td colspan="6">Belum ada riwayat.</td></tr>';
}

function randomKey(id) {
  try {
    const p = read('p', 'p');
    if (p < 5n || !isPrime(p)) throw Error('Isi p dengan bilangan prima (minimal 5) terlebih dahulu.');
    const n = crypto.getRandomValues(new BigUint64Array(2));
    clearResult();
    $(id).value = (((n[0] << 64n) | n[1]) % (p - 2n) + 1n).toString();
  } catch (err) { $('error').textContent = err.message; }
}

TEXT.forEach(t => $('steps').append(Object.assign(document.createElement('li'), { textContent: t })));
$('form').addEventListener('submit', run);
$('form').addEventListener('input', clearResult);
document.querySelectorAll('[data-random]').forEach(x => x.onclick = () => randomKey(x.dataset.random));
document.querySelectorAll('[data-show]').forEach(x => x.onclick = () => {
  const i = $(x.dataset.show);
  i.type = i.type === 'password' ? 'text' : 'password';
});
$('resetBtn').onclick = () => { $('form').reset(); $('a').type = $('b').type = 'password'; clearResult(); };
$('copy').onclick = async e => {
  const btn = e.currentTarget, old = btn.innerHTML;
  try { await navigator.clipboard.writeText(result); btn.textContent = 'Tersalin'; }
  catch { btn.textContent = 'Gagal menyalin'; }
  setTimeout(() => btn.innerHTML = old, 1500);
};
$('clear').onclick = () => { try { localStorage.removeItem(KEY); } catch {} render(); };
render();
window.lucide?.createIcons();
