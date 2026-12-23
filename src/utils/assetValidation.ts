// Verbatim constraints synchronized with firebase-blueprint.json & firestore.rules
export const ASSET_CONSTRAINTS = {
  NAMA_ASET_MIN: 1,
  NAMA_ASET_MAX: 120,
  KODE_ASET_MIN: 1,
  KODE_ASET_MAX: 50,
  KODE_ASET_PATTERN: /^[a-zA-Z0-9_\-./ ]+$/,
  RUANGAN_MIN: 1,
  RUANGAN_MAX: 100,
  TANGGAL_LENGTH: 10,
  TANGGAL_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  CATATAN_MAX: 500,
  DISPLAY_NAME_MAX: 100,
  PHOTO_URL_MAX: 500,
  KONDISI_OPTIONS: ['Baik', 'Perlu Perawatan', 'Rusak Ringan', 'Rusak Berat'] as const,
} as const;

export type AssetKondisi = (typeof ASSET_CONSTRAINTS.KONDISI_OPTIONS)[number];

export interface AssetInput {
  namaAset: string;
  kodeAset: string;
  ruangan: string;
  kondisi: AssetKondisi;
  tanggal: string;
  catatan?: string;
}

export interface AssetRecord extends AssetInput {
  id: string;
  ownerId: string;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof AssetInput, string>>;
  sanitized: AssetInput;
}

export function validateAssetInput(raw: AssetInput): ValidationResult {
  const sanitized: AssetInput = {
    namaAset: raw.namaAset.trim(),
    kodeAset: raw.kodeAset.trim(),
    ruangan: raw.ruangan.trim(),
    kondisi: raw.kondisi,
    tanggal: raw.tanggal.trim(),
    catatan: (raw.catatan ?? '').trim(),
  };

  const errors: Partial<Record<keyof AssetInput, string>> = {};

  if (
    sanitized.namaAset.length < ASSET_CONSTRAINTS.NAMA_ASET_MIN ||
    sanitized.namaAset.length > ASSET_CONSTRAINTS.NAMA_ASET_MAX
  ) {
    errors.namaAset = `Nama aset wajib diisi (maks. ${ASSET_CONSTRAINTS.NAMA_ASET_MAX} karakter).`;
  }

  if (
    sanitized.kodeAset.length < ASSET_CONSTRAINTS.KODE_ASET_MIN ||
    sanitized.kodeAset.length > ASSET_CONSTRAINTS.KODE_ASET_MAX
  ) {
    errors.kodeAset = `Kode aset wajib diisi (maks. ${ASSET_CONSTRAINTS.KODE_ASET_MAX} karakter).`;
  } else if (!ASSET_CONSTRAINTS.KODE_ASET_PATTERN.test(sanitized.kodeAset)) {
    errors.kodeAset = 'Kode aset hanya boleh berisi huruf, angka, spasi, -, _, /, atau titik.';
  }

  if (
    sanitized.ruangan.length < ASSET_CONSTRAINTS.RUANGAN_MIN ||
    sanitized.ruangan.length > ASSET_CONSTRAINTS.RUANGAN_MAX
  ) {
    errors.ruangan = `Ruangan wajib diisi (maks. ${ASSET_CONSTRAINTS.RUANGAN_MAX} karakter).`;
  }

  if (!ASSET_CONSTRAINTS.KONDISI_OPTIONS.includes(sanitized.kondisi)) {
    errors.kondisi = 'Pilih kondisi aset yang valid.';
  }

  if (
    sanitized.tanggal.length !== ASSET_CONSTRAINTS.TANGGAL_LENGTH ||
    !ASSET_CONSTRAINTS.TANGGAL_PATTERN.test(sanitized.tanggal)
  ) {
    errors.tanggal = 'Format tanggal harus YYYY-MM-DD.';
  }

  if ((sanitized.catatan?.length ?? 0) > ASSET_CONSTRAINTS.CATATAN_MAX) {
    errors.catatan = `Catatan maksimal ${ASSET_CONSTRAINTS.CATATAN_MAX} karakter.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized,
  };
}
