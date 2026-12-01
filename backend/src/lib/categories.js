// FR-12: kategori transaksi standar. Satu-satunya sumber daftar kategori — dipakai seed
// (prisma/seed.js), auto-kategorisasi CSV (FR-04), dan rekomendasi pemangkasan (FR-11):
// hanya kategori NON_ESSENTIAL yang boleh direkomendasikan untuk dipangkas.
export const STANDARD_CATEGORIES = [
  { name: 'Makanan Pokok', type: 'ESSENTIAL' },
  { name: 'Transportasi', type: 'ESSENTIAL' },
  { name: 'Sewa/Kos', type: 'ESSENTIAL' },
  { name: 'Tagihan Utilitas', type: 'ESSENTIAL' },
  { name: 'Pendidikan', type: 'ESSENTIAL' },
  { name: 'Kesehatan', type: 'ESSENTIAL' },
  { name: 'Hiburan', type: 'NON_ESSENTIAL' },
  { name: 'Makan di Luar', type: 'NON_ESSENTIAL' },
  { name: 'Langganan Digital', type: 'NON_ESSENTIAL' },
  { name: 'Belanja Pakaian', type: 'NON_ESSENTIAL' },
  { name: 'Kopi/Snack', type: 'NON_ESSENTIAL' },
  { name: 'Gadget', type: 'NON_ESSENTIAL' },
];

// Idempotent (upsert berdasarkan nama unik), jadi aman dijalankan setiap deploy/start.
export async function seedCategories(prisma) {
  for (const { name, type } of STANDARD_CATEGORIES) {
    await prisma.category.upsert({ where: { name }, update: { type }, create: { name, type } });
  }
}
