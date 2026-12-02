import {
  IconBolt,
  IconBus,
  IconCategory,
  IconChefHat,
  IconCoffee,
  IconConfetti,
  IconDeviceMobile,
  IconDeviceTv,
  IconHeartbeat,
  IconHome,
  IconSchool,
  IconShirt,
  IconToolsKitchen2,
} from "@tabler/icons-react";

type TablerIcon = typeof IconCategory;

/** Ikon per kategori standar backend (handoff §6.5). Kategori lain memakai ikon umum. */
const ICONS: Record<string, TablerIcon> = {
  "Makanan Pokok": IconToolsKitchen2,
  Transportasi: IconBus,
  "Sewa/Kos": IconHome,
  "Tagihan Utilitas": IconBolt,
  Pendidikan: IconSchool,
  Kesehatan: IconHeartbeat,
  Hiburan: IconConfetti,
  "Makan di Luar": IconChefHat,
  "Langganan Digital": IconDeviceTv,
  "Belanja Pakaian": IconShirt,
  "Kopi/Snack": IconCoffee,
  Gadget: IconDeviceMobile,
};

type CategoryIconProps = Omit<React.ComponentProps<TablerIcon>, "name"> & { name: string | null | undefined };

/** Ikon kategori; kategori tidak dikenal (atau tanpa kategori) memakai ikon umum. */
export function CategoryIcon({ name, ...props }: CategoryIconProps) {
  const Icon = (name && ICONS[name]) || IconCategory;
  return <Icon {...props} />;
}

/** Warna kotak ikon transaksi: pemasukan biru, esensial lime, non-esensial peach, tanpa kategori abu-abu. */
export function transactionTone(t: { type: "INCOME" | "EXPENSE"; category: { type: "ESSENTIAL" | "NON_ESSENTIAL" } | null }): string {
  if (t.type === "INCOME") return "bg-primary-bg text-primary";
  if (t.category?.type === "ESSENTIAL") return "bg-lime-bg text-lime-fg";
  if (t.category?.type === "NON_ESSENTIAL") return "bg-peach-bg text-peach-fg";
  return "bg-neutral-bg text-neutral-fg";
}
