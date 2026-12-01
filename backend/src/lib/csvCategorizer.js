// FR-04: auto-kategorisasi sederhana transaksi CSV berdasarkan kata kunci di deskripsi mutasi.
// Nama kategori harus sama persis dengan STANDARD_CATEGORIES (src/lib/categories.js).
// Yang tidak cocok dibiarkan tanpa kategori (null) untuk dikategorikan manual oleh user.
//
// Urutan penting: aturan yang lebih spesifik ditaruh di atas (mis. "gofood" → Makan di Luar
// harus dicek sebelum "gojek" → Transportasi). Kata kunci dicocokkan per kata utuh, supaya
// "kos" tidak ikut cocok di "kosmetik" dan "tol" tidak cocok di "toleransi".
const RULES = [
  ['Makan di Luar', ['gofood', 'grabfood', 'shopeefood', 'go food', 'grab food', 'shopee food', 'restoran', 'resto', 'warung', 'warteg', 'mcd', 'mcdonalds', 'kfc', 'burger king', 'solaria', 'hokben', 'pizza hut', 'richeese']],
  ['Kopi/Snack', ['kopi', 'coffee', 'starbucks', 'janji jiwa', 'kopi kenangan', 'fore', 'chatime', 'mixue', 'tomoro', 'point coffee', 'snack']],
  ['Langganan Digital', ['netflix', 'spotify', 'youtube premium', 'youtube', 'disney', 'vidio', 'icloud', 'google one', 'google storage', 'chatgpt', 'openai', 'apple com bill', 'prime video', 'canva']],
  ['Hiburan', ['bioskop', 'cgv', 'xxi', 'cinepolis', 'steam', 'playstation', 'karaoke', 'inul vizta', 'timezone', 'konser', 'loket', 'tiket konser']],
  ['Belanja Pakaian', ['uniqlo', 'h m', 'zara', 'erigo', 'pakaian', 'baju', 'sepatu', 'matahari', 'pull bear']],
  ['Gadget', ['ibox', 'erafone', 'digimap', 'samsung store', 'xiaomi store', 'gadget', 'laptop', 'handphone']],
  ['Transportasi', ['gojek', 'goride', 'gocar', 'go ride', 'go car', 'grab', 'grabbike', 'grabcar', 'maxim', 'krl', 'commuter', 'transjakarta', 'trans jogja', 'mrt', 'lrt', 'kai', 'kereta', 'pertamina', 'spbu', 'shell', 'bensin', 'parkir', 'tol', 'e toll', 'etoll', 'flazz', 'brizzi', 'traveloka']],
  ['Kesehatan', ['apotek', 'apotik', 'kimia farma', 'k24', 'guardian', 'rs', 'rumah sakit', 'klinik', 'dokter', 'halodoc', 'alodokter', 'bpjs', 'puskesmas']],
  ['Tagihan Utilitas', ['pln', 'listrik', 'token listrik', 'pdam', 'air minum', 'indihome', 'telkom', 'biznet', 'first media', 'myrepublic', 'pulsa', 'paket data', 'internet', 'telkomsel', 'xl', 'indosat', 'tri', 'smartfren']],
  ['Sewa/Kos', ['kos', 'kost', 'sewa', 'kontrakan']],
  ['Pendidikan', ['ukt', 'spp', 'kampus', 'universitas', 'ugm', 'kursus', 'les', 'udemy', 'coursera', 'buku', 'gramedia', 'fotokopi']],
  ['Makanan Pokok', ['indomaret', 'alfamart', 'alfamidi', 'superindo', 'hypermart', 'transmart', 'giant', 'lotte mart', 'pasar', 'beras', 'sayur', 'telur', 'minyak goreng', 'sembako']],
];

const normalize = (text) => ` ${String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

const MATCHERS = RULES.map(([category, keywords]) => [category, keywords.map((keyword) => normalize(keyword))]);

// Mengembalikan nama kategori atau null. Hanya pengeluaran yang dikategorikan: pemasukan
// (gaji, transfer masuk) tidak punya kategori di STANDARD_CATEGORIES.
export function suggestCategory(description, type) {
  if (type !== 'EXPENSE' || !description) return null;
  const text = normalize(description);
  for (const [category, keywords] of MATCHERS) {
    if (keywords.some((keyword) => text.includes(keyword))) return category;
  }
  return null;
}

export const CATEGORY_RULES = RULES;
