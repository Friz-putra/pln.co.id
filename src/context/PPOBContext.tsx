import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  UserRole,
  Pelanggan,
  Tagihan,
  Pembayaran,
  Settlement,
  MutasiBank,
  DetailRekonsiliasi,
  KasusSelisih,
  Jurnal,
  AuditLog,
  Bank,
  AppUser,
  PermissionItem
} from '../types/ppob';
import {
  INITIAL_BANKS,
  INITIAL_PELANGGAN,
  INITIAL_TAGIHAN,
  INITIAL_PEMBAYARAN,
  INITIAL_SETTLEMENT,
  INITIAL_MUTASI_BANK,
  INITIAL_DETAIL_REKONSILIASI,
  INITIAL_KASUS_SELISIH,
  INITIAL_JURNAL,
  INITIAL_AUDIT_LOG,
  INITIAL_USERS,
  PERMISSION_ITEMS,
  INITIAL_ROLE_PERMISSIONS
} from '../data/initialData';
import { useAuth } from './AuthContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  SHARED_COLLECTIONS,
  resetWorkspaceSimulationData,
  stripUndefined,
  subscribeSharedCollection,
  workspaceDocRef,
} from '../services/workspaceService';

export type PageId = 
  | 'aset'
  | 'dashboard'
  | 'pembayaran'
  | 'bukti'
  | 'settlement'
  | 'rekonsiliasi'
  | 'investigasi'
  | 'jurnal'
  | 'workflow'
  | 'erd'
  | 'audit'
  | 'portal_pelanggan'
  | 'user_management';

interface PPOBContextType {
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedTrxId: string;
  setSelectedTrxId: (id: string) => void;
  selectedKasusId: string;
  setSelectedKasusId: (id: string) => void;
  selectedPelangganId: string;
  setSelectedPelangganId: (id: string) => void;
  isAuthenticated: boolean;
  setIsAuthenticated: (val: boolean) => void;
  login: (role?: UserRole, username?: string) => void;
  logout: () => void;
  currentUser?: AppUser;
  
  // Data
  banks: Bank[];
  pelangganList: Pelanggan[];
  tagihanList: Tagihan[];
  pembayaranList: Pembayaran[];
  settlementList: Settlement[];
  mutasiBankList: MutasiBank[];
  rekonsiliasiList: DetailRekonsiliasi[];
  kasusSelisihList: KasusSelisih[];
  jurnalList: Jurnal[];
  auditLogs: AuditLog[];

  // User Management & Permissions
  users: AppUser[];
  permissionItems: PermissionItem[];
  rolePermissions: Record<UserRole, Record<string, boolean>>;
  addUser: (user: Omit<AppUser, 'user_id' | 'created_at'>) => void;
  updateUser: (userId: string, data: Partial<AppUser>) => void;
  deleteUser: (userId: string) => { success: boolean; message: string };
  toggleUserStatus: (userId: string) => void;
  resetUserPassword: (userId: string) => { success: boolean; message: string };
  updateRolePermission: (role: UserRole, permissionKey: string, allowed: boolean) => void;
  updateUserCustomPermission: (userId: string, permissionKey: string, allowed: boolean) => void;
  resetPermissionsToDefault: () => void;
  hasPermission: (permissionKey: string, role?: UserRole, userId?: string) => boolean;


  // Theme
  isDarkMode: boolean;
  toggleDarkMode: () => void;

  // Actions
  findPelangganWithTagihan: (nomor: string) => { pelanggan?: Pelanggan; tagihan?: Tagihan } | null;
  processPayment: (params: {
    pelangganId: string;
    tagihanId: string;
    nominalPln: number;
    adminKanal: number;
  }) => Promise<{ success: boolean; pembayaranId: string; error?: string }>;
  
  runReconciliation: (bankCode: string, date: string) => void;
  approveInvestigation: (kasusId: string, approve: boolean, notes?: string) => { success: boolean; message: string };
  completeDiscrepancyTransfer: (kasusId: string) => { success: boolean; message: string };
  updateKasusProposal: (kasusId: string, penyebab: string, usulan: string) => void;
  postJournals: (jurnalIds: string[]) => { success: boolean; count: number; error?: string };
  resetDataToDefault: () => void;
}

const PPOBContext = createContext<PPOBContextType | undefined>(undefined);

function extractTrailingNumber(id: string): number {
  const m = id.match(/(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
}

function logFirestoreWriteError(op: OperationType, path: string, err: unknown) {
  try {
    handleFirestoreError(err, op, path);
  } catch (wrapped) {
    console.error(wrapped);
  }
}

export const PPOBProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, authReady, workspaceReady } = useAuth();
  const [currentRole, setCurrentRoleState] = useState<UserRole>('KEUANGAN_DISTRIBUSI');
  const [activePage, setActivePage] = useState<PageId>('aset');
  const [selectedTrxId, setSelectedTrxId] = useState<string>('TRX-003');
  const [selectedKasusId, setSelectedKasusId] = useState<string>('KAS-001');
  const [selectedPelangganId, setSelectedPelangganId] = useState<string>('PEL-003');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // Dark Mode Theme State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sia_ppob_theme');
      if (saved) return saved === 'dark';
      return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (isDarkMode) {
        document.documentElement.classList.add('dark');
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('sia_ppob_theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('sia_ppob_theme', 'light');
      }
    } catch (e) {
      console.error(e);
    }
  }, [isDarkMode]);

  const toggleDarkMode = () => {
    setIsDarkMode(prev => !prev);
  };

  const setCurrentRole = (role: UserRole) => {
    setCurrentRoleState(role);
    const matchedUser = users.find(u => u.role === role);
    if (matchedUser) {
      setActiveUsername(matchedUser.username);
    }
    if (role === 'PELANGGAN') {
      setActivePage('portal_pelanggan');
    } else if (activePage === 'portal_pelanggan') {
      setActivePage('dashboard');
    }
  };

  const [activeUsername, setActiveUsername] = useState<string>('petugas');

  // Core state collections
  const [banks] = useState<Bank[]>(INITIAL_BANKS);
  const [pelangganList, setPelangganList] = useState<Pelanggan[]>(INITIAL_PELANGGAN);
  const [tagihanList, setTagihanList] = useState<Tagihan[]>(INITIAL_TAGIHAN);
  const [pembayaranList, setPembayaranList] = useState<Pembayaran[]>(INITIAL_PEMBAYARAN);
  const [settlementList, setSettlementList] = useState<Settlement[]>(INITIAL_SETTLEMENT);
  const [mutasiBankList, setMutasiBankList] = useState<MutasiBank[]>(INITIAL_MUTASI_BANK);
  const [rekonsiliasiList, setRekonsiliasiList] = useState<DetailRekonsiliasi[]>(INITIAL_DETAIL_REKONSILIASI);
  const [kasusSelisihList, setKasusSelisihList] = useState<KasusSelisih[]>(INITIAL_KASUS_SELISIH);
  const [jurnalList, setJurnalList] = useState<Jurnal[]>(INITIAL_JURNAL);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOG);

  // User Management State
  const [users, setUsers] = useState<AppUser[]>(INITIAL_USERS);
  const [rolePermissions, setRolePermissions] = useState<Record<UserRole, Record<string, boolean>>>(INITIAL_ROLE_PERMISSIONS);
  const permissionItems = PERMISSION_ITEMS;

  const currentUser = users.find(u => u.username === activeUsername && u.role === currentRole) ||
                      users.find(u => u.role === currentRole) ||
                      users.find(u => u.username === activeUsername) ||
                      users[0];

  const login = (role?: UserRole, username?: string) => {
    setIsAuthenticated(true);
    const cleanUsername = username?.toLowerCase().trim();
    let matchedUser = users.find(u => 
      u.username.toLowerCase() === cleanUsername || 
      u.nama_lengkap.toLowerCase() === cleanUsername
    );
    if (role && !matchedUser) {
      matchedUser = users.find(u => u.role === role);
    }
    if (matchedUser) {
      setActiveUsername(matchedUser.username);
      setCurrentRoleState(matchedUser.role);
      if (matchedUser.role === 'PELANGGAN') {
        setActivePage('portal_pelanggan');
      } else {
        setActivePage('dashboard');
      }
    } else if (role) {
      setCurrentRole(role);
    }
  };

  const logout = () => {
    setIsAuthenticated(false);
  };

  // Real-time Firestore listeners for shared team workspace/main collections
  useEffect(() => {
    if (!authReady || !workspaceReady || !user?.uid) {
      return;
    }

    const unsubscribers: Array<() => void> = [];

    unsubscribers.push(
      subscribeSharedCollection<Tagihan>('tagihan', (items) => {
        items.sort((a, b) => a.tagihan_id.localeCompare(b.tagihan_id));
        setTagihanList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<Pembayaran>('cashTransactions', (items) => {
        items.sort((a, b) => a.pembayaran_id.localeCompare(b.pembayaran_id));
        setPembayaranList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<Settlement>('settlements', (items) => {
        items.sort((a, b) => a.settlement_id.localeCompare(b.settlement_id));
        setSettlementList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<MutasiBank>('mutasiBank', (items) => {
        items.sort((a, b) => a.mutasi_id.localeCompare(b.mutasi_id));
        setMutasiBankList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<DetailRekonsiliasi>('rekonsiliasi', (items) => {
        items.sort((a, b) => a.hasil_id.localeCompare(b.hasil_id));
        setRekonsiliasiList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<KasusSelisih>('kasusSelisih', (items) => {
        items.sort((a, b) => a.kasus_id.localeCompare(b.kasus_id));
        setKasusSelisihList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<Jurnal>('jurnals', (items) => {
        items.sort((a, b) => a.jurnal_id.localeCompare(b.jurnal_id));
        setJurnalList(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<AuditLog>('auditLogs', (items) => {
        items.sort((a, b) => b.waktu.localeCompare(a.waktu) || b.log_id.localeCompare(a.log_id));
        setAuditLogs(items);
      })
    );

    unsubscribers.push(
      subscribeSharedCollection<AppUser>('staffUsers', (items) => {
        items.sort((a, b) => a.user_id.localeCompare(b.user_id));
        setUsers(items);
      })
    );

    const permRef = workspaceDocRef('config', 'rolePermissions');
    unsubscribers.push(
      onSnapshot(
        permRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data.permissions && typeof data.permissions === 'object') {
              setRolePermissions(data.permissions as Record<UserRole, Record<string, boolean>>);
            }
          }
        },
        (err) => {
          logFirestoreWriteError(OperationType.GET, `${SHARED_COLLECTIONS.config}/rolePermissions`, err);
        }
      )
    );

    return () => {
      for (const unsub of unsubscribers) {
        unsub();
      }
    };
  }, [authReady, workspaceReady, user?.uid]);

  // Business data persistence is handled by Firebase Firestore under workspace/main.


  // Lookup customer and bill
  const findPelangganWithTagihan = (nomor: string) => {
    const cleanNo = nomor.trim();
    const pel = pelangganList.find(p => p.nomor_pelanggan === cleanNo);
    if (!pel) return null;
    const tagihan = tagihanList.find(t => t.pelanggan_id === pel.pelanggan_id);
    return { pelanggan: pel, tagihan };
  };

  // Payment process simulation (W01-W07)
  const processPayment = async ({
    pelangganId,
    tagihanId,
    nominalPln,
    adminKanal
  }: {
    pelangganId: string;
    tagihanId: string;
    nominalPln: number;
    adminKanal: number;
  }): Promise<{ success: boolean; pembayaranId: string; error?: string }> => {
    const pel = pelangganList.find(p => p.pelanggan_id === pelangganId);
    const tag = tagihanList.find(t => t.tagihan_id === tagihanId);

    if (!pel || !tag) {
      return { success: false, pembayaranId: '', error: 'Data pelanggan atau tagihan tidak ditemukan' };
    }

    if (tag.status === 'LUNAS') {
      return { success: false, pembayaranId: '', error: 'Tagihan untuk periode ini sudah LUNAS' };
    }

    // Sequence identifiers computed from max existing ID to avoid collisions across team users
    const maxIdx = pembayaranList.reduce(
      (max, item) => Math.max(max, extractTrailingNumber(item.pembayaran_id)),
      0
    );
    const nextIdx = maxIdx + 1;
    const padIdx = String(nextIdx).padStart(3, '0');
    const newTrxId = `TRX-${padIdx}`;
    const newBankRef = `BNK-20261020-${padIdx}`;
    const newIdempKey = `IDEMP-20261020-${padIdx}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const newSetId = `SET-${padIdx}`;
    const newMutId = `MUT-${padIdx}`;
    const newTfRef = `TF-${padIdx}`;
    const newRknId = `RKN-${padIdx}`;
    const newJrnId = `JRN-${padIdx}`;
    const nowWIB = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB';

    // 1. Mark Tagihan LUNAS (W06A)
    const updatedTagihan = tagihanList.map(t => 
      t.tagihan_id === tagihanId ? { ...t, status: 'LUNAS' as const } : t
    );
    setTagihanList(updatedTagihan);

    // 2. Create Pembayaran (W05)
    const newPembayaran: Pembayaran = {
      pembayaran_id: newTrxId,
      point_id: 'PPOB-JKT-01',
      petugas_id: 'USR-PETUGAS-01',
      idempotency_key: newIdempKey,
      ref_bank: newBankRef,
      nominal_pln: nominalPln,
      admin: adminKanal,
      status: 'SUKSES',
      waktu_bayar: `2026-10-20 ${nowWIB}`,
      nomor_pelanggan: pel.nomor_pelanggan,
      nama_pelanggan: pel.nama,
      periode_tagihan: tag.periode,
      tagihan_id: tag.tagihan_id
    };
    setPembayaranList(prev => [...prev, newPembayaran]);

    // 3. Create Settlement (W06B)
    const newSettlement: Settlement = {
      settlement_id: newSetId,
      bank_id: 'BANK-01',
      ref_settlement: newTfRef,
      tanggal: '2026-10-20',
      status: 'DITERIMA',
      pembayaran_id: newTrxId,
      nominal_pln: nominalPln
    };
    setSettlementList(prev => [...prev, newSettlement]);

    // 4. Create Mutasi Bank (W06B)
    const newMutasi: MutasiBank = {
      mutasi_id: newMutId,
      bank_id: 'BANK-01',
      ref_transfer: newTfRef,
      waktu_mutasi: `2026-10-20 ${nowWIB}`,
      kredit: nominalPln, // full transfer
      keterangan: `Settlement PPOB PLN Batch ${nextIdx} - ${newTrxId}`
    };
    setMutasiBankList(prev => [...prev, newMutasi]);

    // 5. Create Detail Rekonsiliasi (W08)
    const newRecon: DetailRekonsiliasi = {
      hasil_id: newRknId,
      rekonsiliasi_id: 'RKN-20261020-01',
      settlement_id: newSetId,
      mutasi_id: newMutId,
      status_hasil: 'COCOK',
      ekspektasi: nominalPln,
      aktual: nominalPln,
      selisih: 0,
      tindakan: 'Siap jurnal'
    };
    setRekonsiliasiList(prev => [...prev, newRecon]);

    // 6. Create Draft Journal (W11)
    const newJurnal: Jurnal = {
      jurnal_id: newJrnId,
      hasil_id: newRknId,
      settlement_id: newSetId,
      unit_id: 'UPJ Simulasi',
      pembuat_id: 'USR-AKUNTANSI-01',
      tanggal: '2026-10-20',
      status: 'DRAF',
      total_debit: nominalPln,
      total_kredit: nominalPln,
      keterangan: `Penerimaan Kas PPOB PLN - ${newSetId} / ${newTrxId} Pelanggan ${pel.nomor_pelanggan}`,
      detail: [
        {
          baris_id: `B-${padIdx}-1`,
          jurnal_id: newJrnId,
          kode_akun: '1101',
          nama_akun: 'Kas / Bank receipt PLN',
          debit: nominalPln,
          kredit: 0,
          keterangan: `Penerimaan dana terkonfirmasi hasil rekonsiliasi ${newRknId}`
        },
        {
          baris_id: `B-${padIdx}-2`,
          jurnal_id: newJrnId,
          kode_akun: '1201',
          nama_akun: 'Piutang pelanggan',
          debit: 0,
          kredit: nominalPln,
          keterangan: `Pelunasan piutang tagihan pelanggan periode ${tag.periode}`
        }
      ]
    };
    setJurnalList(prev => [...prev, newJurnal]);

    // 7. Audit log
    const newLog: AuditLog = {
      log_id: `LOG-${padIdx}`,
      aktor_sistem: 'Petugas PPOB & Switching PLN (W01-W07)',
      entitas: 'PEMBAYARAN',
      entitas_id: newTrxId,
      aksi: 'TRANSAKSI_LUNAS_TERVERIFIKASI',
      correlation_id: newIdempKey,
      sebelum: { status_tagihan: 'BELUM LUNAS' },
      sesudah: { status: 'SUKSES', nominal_pln: nominalPln, ref_bank: newBankRef },
      waktu: `2026-10-20 ${nowWIB}`
    };
    setAuditLogs(prev => [newLog, ...prev]);

    // Persist atomically to shared Firestore workspace/main so all team members see it live
    if (user?.uid) {
      const batch = writeBatch(db);
      batch.update(workspaceDocRef('tagihan', tagihanId), { status: 'LUNAS' });
      batch.set(workspaceDocRef('cashTransactions', newTrxId), stripUndefined({ ...newPembayaran }));
      batch.set(workspaceDocRef('settlements', newSetId), stripUndefined({ ...newSettlement }));
      batch.set(workspaceDocRef('mutasiBank', newMutId), stripUndefined({ ...newMutasi }));
      batch.set(workspaceDocRef('rekonsiliasi', newRknId), stripUndefined({ ...newRecon }));
      batch.set(workspaceDocRef('jurnals', newJrnId), stripUndefined({ ...newJurnal }));
      batch.set(workspaceDocRef('auditLogs', newLog.log_id), stripUndefined({ ...newLog }));
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, SHARED_COLLECTIONS.cashTransactions);
      }
    }

    setSelectedTrxId(newTrxId);
    return { success: true, pembayaranId: newTrxId };
  };

  // Re-run automatic reconciliation
  const runReconciliation = (_bankCode: string, _date: string) => {
    // Re-check each settlement with mutasi bank
    const recomputed = settlementList.map((set, idx) => {
      const mut = mutasiBankList.find(m => m.ref_transfer === set.ref_settlement);
      const existing = rekonsiliasiList.find(r => r.settlement_id === set.settlement_id);

      const ekspektasi = set.nominal_pln;
      const aktual = mut ? mut.kredit : 0;
      const selisih = aktual - ekspektasi;

      let status_hasil: 'COCOK' | 'SELISIH' | 'TERTUNDA' = 'COCOK';
      let tindakan = 'Siap jurnal';

      if (!mut) {
        status_hasil = 'TERTUNDA';
        tindakan = 'Tunggu mutasi bank';
      } else if (selisih !== 0) {
        status_hasil = 'SELISIH';
        tindakan = `Buka ${existing?.kasus_id || 'KAS-001'}`;
      }

      return {
        hasil_id: existing ? existing.hasil_id : `RKN-${String(idx + 1).padStart(3, '0')}`,
        rekonsiliasi_id: 'RKN-20261020-01',
        settlement_id: set.settlement_id,
        mutasi_id: mut ? mut.mutasi_id : null,
        status_hasil,
        ekspektasi,
        aktual,
        selisih,
        kasus_id: existing?.kasus_id,
        tindakan
      };
    });

    setRekonsiliasiList(recomputed);

    const newLog: AuditLog = {
      log_id: `LOG-RECON-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (W08)`,
      entitas: 'REKONSILIASI',
      entitas_id: 'RKN-20261020-01',
      aksi: 'JALANKAN_PENCOCOKAN_OTOMATIS',
      correlation_id: `RKN-RUN-${Date.now()}`,
      sebelum: null,
      sesudah: { total_items: recomputed.length, matched: recomputed.filter(r => r.status_hasil === 'COCOK').length },
      waktu: `2026-10-20 ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
    };
    setAuditLogs(prev => [newLog, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      for (const rec of recomputed) {
        batch.set(workspaceDocRef('rekonsiliasi', rec.hasil_id), stripUndefined({ ...rec }));
      }
      batch.set(workspaceDocRef('auditLogs', newLog.log_id), stripUndefined({ ...newLog }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, SHARED_COLLECTIONS.rekonsiliasi, err);
      });
    }
  };

  // Update proposal by Keuangan
  const updateKasusProposal = (kasusId: string, penyebab: string, usulan: string) => {
    setKasusSelisihList(prev => {
      const next = prev.map(k => {
        if (k.kasus_id === kasusId) {
          const updatedItem: KasusSelisih = {
            ...k,
            penyebab,
            usulan,
            status: 'DIAJUKAN',
            riwayat: [
              ...k.riwayat,
              {
                waktu: `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`,
                aktor: 'Petugas Keuangan',
                keterangan: 'Penyebab dan usulan tindak lanjut diperbarui.',
                status: 'DIAJUKAN'
              }
            ]
          };
          if (user?.uid) {
            void updateDoc(workspaceDocRef('kasusSelisih', kasusId), {
              penyebab: updatedItem.penyebab,
              usulan: updatedItem.usulan,
              status: updatedItem.status,
              riwayat: updatedItem.riwayat,
            }).catch((err) => {
              logFirestoreWriteError(OperationType.UPDATE, `${SHARED_COLLECTIONS.kasusSelisih}/${kasusId}`, err);
            });
          }
          return updatedItem;
        }
        return k;
      });
      return next;
    });
  };

  // Supervisor Approval (W10) - Segregation of duties enforced
  const approveInvestigation = (kasusId: string, approve: boolean, notes?: string) => {
    if (currentRole !== 'SUPERVISOR' && currentRole !== 'ADMIN') {
      return {
        success: false,
        message: 'Akses Ditolak: Hanya role SUPERVISOR atau ADMIN yang memiliki otorisasi persetujuan investigasi (Pemisahan Tugas W10).'
      };
    }

    const target = kasusSelisihList.find(k => k.kasus_id === kasusId);
    if (!target) return { success: false, message: 'Kasus selisih tidak ditemukan' };

    const newStatus = approve ? 'DISETUJUI' : 'DIKEMBALIKAN';
    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;

    const updated = kasusSelisihList.map(k => {
      if (k.kasus_id === kasusId) {
        return {
          ...k,
          status: newStatus as any,
          penyetuju_id: 'USR-SPV-01',
          penyetuju_nama: 'Supervisor Keuangan & Pendapatan',
          riwayat: [
            ...k.riwayat,
            {
              waktu: nowTime,
              aktor: 'Supervisor Keuangan (W10)',
              keterangan: approve 
                ? (notes || 'Usulan disetujui. Menunggu penerimaan pelengkapan dana oleh bank aggregator.')
                : (notes || 'Usulan dikembalikan untuk perbaikan verifikasi.'),
              status: newStatus as any
            }
          ]
        };
      }
      return k;
    });

    const newAuditEntry: AuditLog = {
      log_id: `LOG-APPR-${Date.now().toString().slice(-4)}`,
      aktor_sistem: 'Supervisor Keuangan (W10)',
      entitas: 'KASUS_SELISIH',
      entitas_id: kasusId,
      aksi: approve ? 'PERSETUJUAN_USULAN_SELESAI' : 'REVISI_USULAN_DIMINTA',
      correlation_id: `SPV-APPR-${kasusId}`,
      sebelum: { status: target.status },
      sesudah: { status: newStatus },
      waktu: `2026-10-20 ${nowTime}`
    };

    setKasusSelisihList(updated);
    setAuditLogs(prev => [newAuditEntry, ...prev]);

    const updatedTarget = updated.find(k => k.kasus_id === kasusId);
    if (user?.uid && updatedTarget) {
      const batch = writeBatch(db);
      batch.update(workspaceDocRef('kasusSelisih', kasusId), {
        status: updatedTarget.status,
        penyetuju_id: updatedTarget.penyetuju_id,
        penyetuju_nama: updatedTarget.penyetuju_nama,
        riwayat: updatedTarget.riwayat,
      });
      batch.set(workspaceDocRef('auditLogs', newAuditEntry.log_id), stripUndefined({ ...newAuditEntry }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, `${SHARED_COLLECTIONS.kasusSelisih}/${kasusId}`, err);
      });
    }

    return {
      success: true,
      message: approve 
        ? 'Usulan investigasi berhasil disetujui oleh Supervisor!' 
        : 'Kasus berhasil dikembalikan ke Keuangan untuk revisi.'
    };
  };

  // Complete Discrepancy Transfer (+50.000) simulation
  const completeDiscrepancyTransfer = (kasusId: string) => {
    const target = kasusSelisihList.find(k => k.kasus_id === kasusId);
    if (!target) return { success: false, message: 'Kasus tidak ditemukan' };

    // 1. Update Mutasi Bank credit to full 450.000
    setMutasiBankList(prev => prev.map(m => {
      if (m.mutasi_id === target.mutasi_id) {
        return {
          ...m,
          kredit: 450000,
          keterangan: 'Settlement PPOB PLN Batch 3 - Pelunasan transfer susulan +Rp50.000 terverifikasi'
        };
      }
      return m;
    }));

    // 2. Update Detail Rekonsiliasi to COCOK
    setRekonsiliasiList(prev => prev.map(r => {
      if (r.settlement_id === target.settlement_id) {
        return {
          ...r,
          aktual: 450000,
          selisih: 0,
          status_hasil: 'COCOK',
          tindakan: 'Siap jurnal'
        };
      }
      return r;
    }));

    // 3. Update Kasus to SELESAI
    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    setKasusSelisihList(prev => prev.map(k => {
      if (k.kasus_id === kasusId) {
        return {
          ...k,
          aktual: 450000,
          kekurangan: 0,
          status: 'SELESAI',
          riwayat: [
            ...k.riwayat,
            {
              waktu: nowTime,
              aktor: 'Bank Aggregator & Rekonsiliasi Otomatis',
              keterangan: 'Pelengkapan transfer Rp50.000 diterima & rekonsiliasi berhasil COCOK (0 selisih). Kasus ditutup.',
              status: 'SELESAI'
            }
          ]
        };
      }
      return k;
    }));

    // 4. Create Jurnal for SET-003 now that it's matched!
    const existingJrn = jurnalList.find(j => j.settlement_id === target.settlement_id);
    if (!existingJrn) {
      const newJrn: Jurnal = {
        jurnal_id: 'JRN-003',
        hasil_id: target.hasil_id,
        settlement_id: target.settlement_id,
        unit_id: 'UPJ Simulasi',
        pembuat_id: 'USR-AKUNTANSI-01',
        tanggal: '2026-10-20',
        status: 'DRAF',
        total_debit: 450000,
        total_kredit: 450000,
        keterangan: `Penerimaan Kas PPOB PLN - ${target.settlement_id} (Paska Resolusi Selisih)`,
        detail: [
          {
            baris_id: 'B-05',
            jurnal_id: 'JRN-003',
            kode_akun: '1101',
            nama_akun: 'Kas / Bank receipt PLN',
            debit: 450000,
            kredit: 0,
            keterangan: 'Penerimaan dana terkonfirmasi paska penutupan kasus KAS-001'
          },
          {
            baris_id: 'B-06',
            jurnal_id: 'JRN-003',
            kode_akun: '1201',
            nama_akun: 'Piutang pelanggan',
            debit: 0,
            kredit: 450000,
            keterangan: 'Pelunasan piutang pelanggan periode Oktober 2026'
          }
        ]
      };
      setJurnalList(prev => [...prev, newJrn]);
    }

    const resolveAudit: AuditLog = {
      log_id: `LOG-RESOLVE-${Date.now().toString().slice(-4)}`,
      aktor_sistem: 'Sistem Integrasi Perbankan & Rekonsiliasi',
      entitas: 'KASUS_SELISIH',
      entitas_id: kasusId,
      aksi: 'PELUNASAN_DANA_DAN_RESOLUSI_KASUS',
      correlation_id: `RES-${kasusId}`,
      sebelum: { status: 'DISETUJUI', kekurangan: 50000 },
      sesudah: { status: 'SELESAI', kekurangan: 0, hasil_rekonsiliasi: 'COCOK' },
      waktu: `2026-10-20 ${nowTime}`
    };

    setAuditLogs(prev => [resolveAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      batch.update(workspaceDocRef('mutasiBank', target.mutasi_id), {
        kredit: 450000,
        keterangan: 'Settlement PPOB PLN Batch 3 - Pelunasan transfer susulan +Rp50.000 terverifikasi',
      });
      const reconTarget = rekonsiliasiList.find(r => r.settlement_id === target.settlement_id);
      if (reconTarget) {
        batch.update(workspaceDocRef('rekonsiliasi', reconTarget.hasil_id), {
          aktual: 450000,
          selisih: 0,
          status_hasil: 'COCOK',
          tindakan: 'Siap jurnal',
        });
      }
      const nextRiwayat = [
        ...target.riwayat,
        {
          waktu: nowTime,
          aktor: 'Bank Aggregator & Rekonsiliasi Otomatis',
          keterangan: 'Pelengkapan transfer Rp50.000 diterima & rekonsiliasi berhasil COCOK (0 selisih). Kasus ditutup.',
          status: 'SELESAI' as const,
        },
      ];
      batch.update(workspaceDocRef('kasusSelisih', kasusId), {
        aktual: 450000,
        kekurangan: 0,
        status: 'SELESAI',
        riwayat: nextRiwayat,
      });
      if (!existingJrn) {
        const createdJrn: Jurnal = {
          jurnal_id: 'JRN-003',
          hasil_id: target.hasil_id,
          settlement_id: target.settlement_id,
          unit_id: 'UPJ Simulasi',
          pembuat_id: 'USR-AKUNTANSI-01',
          tanggal: '2026-10-20',
          status: 'DRAF',
          total_debit: 450000,
          total_kredit: 450000,
          keterangan: `Penerimaan Kas PPOB PLN - ${target.settlement_id} (Paska Resolusi Selisih)`,
          detail: [
            {
              baris_id: 'B-05',
              jurnal_id: 'JRN-003',
              kode_akun: '1101',
              nama_akun: 'Kas / Bank receipt PLN',
              debit: 450000,
              kredit: 0,
              keterangan: 'Penerimaan dana terkonfirmasi paska penutupan kasus KAS-001',
            },
            {
              baris_id: 'B-06',
              jurnal_id: 'JRN-003',
              kode_akun: '1201',
              nama_akun: 'Piutang pelanggan',
              debit: 0,
              kredit: 450000,
              keterangan: 'Pelunasan piutang pelanggan periode Oktober 2026',
            },
          ],
        };
        batch.set(workspaceDocRef('jurnals', 'JRN-003'), stripUndefined({ ...createdJrn }));
      }
      batch.set(workspaceDocRef('auditLogs', resolveAudit.log_id), stripUndefined({ ...resolveAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, `${SHARED_COLLECTIONS.kasusSelisih}/${kasusId}`, err);
      });
    }

    return {
      success: true,
      message: 'Pelengkapan transfer Rp50.000 berhasil dicatatkan! Hasil rekonsiliasi kini COCOK dan siap dijurnal.'
    };
  };

  // Post journals to general ledger (W11)
  const postJournals = (jurnalIds: string[]) => {
    // Check if any belongs to an unresolved discrepancy
    const blockedJurnals = jurnalList.filter(j => {
      if (!jurnalIds.includes(j.jurnal_id)) return false;
      const rekon = rekonsiliasiList.find(r => r.settlement_id === j.settlement_id);
      return rekon && rekon.status_hasil === 'SELISIH';
    });

    if (blockedJurnals.length > 0) {
      return {
        success: false,
        count: 0,
        error: `Gagal posting: Jurnal ${blockedJurnals.map(j => j.jurnal_id).join(', ')} diblokir karena masih dalam kasus selisih yang belum selesai.`
      };
    }

    setJurnalList(prev => prev.map(j => {
      if (jurnalIds.includes(j.jurnal_id)) {
        return { ...j, status: 'POSTED' };
      }
      return j;
    }));

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const postAudit: AuditLog = {
      log_id: `LOG-POST-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (W11)`,
      entitas: 'JURNAL',
      entitas_id: jurnalIds.join(', '),
      aksi: 'POSTING_JURNAL_KE_BUKU_BESAR',
      correlation_id: `POST-BATCH-${Date.now().toString().slice(-4)}`,
      sebelum: { status: 'DRAF' },
      sesudah: { status: 'POSTED', posted_count: jurnalIds.length },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [postAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      for (const jId of jurnalIds) {
        batch.update(workspaceDocRef('jurnals', jId), { status: 'POSTED' });
      }
      batch.set(workspaceDocRef('auditLogs', postAudit.log_id), stripUndefined({ ...postAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, SHARED_COLLECTIONS.jurnals, err);
      });
    }

    return {
      success: true,
      count: jurnalIds.length
    };
  };

  // User Management Actions (stored in workspace/main/staffUsers — NOT /users/{uid})
  const addUser = (newUser: Omit<AppUser, 'user_id' | 'created_at'>) => {
    const maxUsr = users.reduce((max, u) => Math.max(max, extractTrailingNumber(u.user_id)), 0);
    const pad = String(maxUsr + 1).padStart(3, '0');
    const createdUser: AppUser = {
      ...newUser,
      user_id: `USR-${pad}`,
      created_at: new Date().toISOString().split('T')[0],
      last_login: '-'
    };
    setUsers(prev => [createdUser, ...prev]);

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-USR-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PENGGUNA',
      entitas_id: createdUser.user_id,
      aksi: 'TAMBAH_PENGGUNA_BARU',
      correlation_id: `USR-ADD-${createdUser.username.toUpperCase()}`,
      sebelum: null,
      sesudah: { username: createdUser.username, role: createdUser.role, unit: createdUser.unit_pln },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      batch.set(workspaceDocRef('staffUsers', createdUser.user_id), stripUndefined({ ...createdUser }));
      batch.set(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.CREATE, `${SHARED_COLLECTIONS.staffUsers}/${createdUser.user_id}`, err);
      });
    }
  };

  const updateUser = (userId: string, data: Partial<AppUser>) => {
    const existing = users.find(u => u.user_id === userId);
    setUsers(prev => prev.map(u => u.user_id === userId ? { ...u, ...data } : u));

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-USR-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PENGGUNA',
      entitas_id: userId,
      aksi: 'PERBARUI_PROFIL_PENGGUNA',
      correlation_id: `USR-UPD-${userId}`,
      sebelum: existing ? { role: existing.role, unit: existing.unit_pln, status: existing.status } : null,
      sesudah: stripUndefined(data as Record<string, unknown>),
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid && existing) {
      const batch = writeBatch(db);
      batch.update(workspaceDocRef('staffUsers', userId), stripUndefined(data as Record<string, unknown>));
      batch.set(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.UPDATE, `${SHARED_COLLECTIONS.staffUsers}/${userId}`, err);
      });
    }
  };

  const deleteUser = (userId: string): { success: boolean; message: string } => {
    const target = users.find(u => u.user_id === userId);
    if (!target) return { success: false, message: 'Pengguna tidak ditemukan' };
    if (target.role === 'ADMIN' && users.filter(u => u.role === 'ADMIN').length <= 1) {
      return { success: false, message: 'Tidak dapat menghapus satu-satunya akun Administrator sistem' };
    }

    setUsers(prev => prev.filter(u => u.user_id !== userId));

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-USR-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PENGGUNA',
      entitas_id: userId,
      aksi: 'HAPUS_PENGGUNA',
      correlation_id: `USR-DEL-${userId}`,
      sebelum: { username: target.username, role: target.role },
      sesudah: null,
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      void deleteDoc(workspaceDocRef('staffUsers', userId)).catch((err) => {
        logFirestoreWriteError(OperationType.DELETE, `${SHARED_COLLECTIONS.staffUsers}/${userId}`, err);
      });
      void setDoc(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit })).catch((err) => {
        logFirestoreWriteError(OperationType.CREATE, `${SHARED_COLLECTIONS.auditLogs}/${newAudit.log_id}`, err);
      });
    }

    return { success: true, message: `Akun ${target.nama_lengkap} (${target.username}) berhasil dihapus` };
  };

  const toggleUserStatus = (userId: string) => {
    const target = users.find(u => u.user_id === userId);
    if (!target) return;
    const newStatus = target.status === 'AKTIF' ? 'NONAKTIF' : 'AKTIF';
    setUsers(prev => prev.map(u => u.user_id === userId ? { ...u, status: newStatus } : u));

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-USR-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PENGGUNA',
      entitas_id: userId,
      aksi: newStatus === 'AKTIF' ? 'AKTIFKAN_PENGGUNA' : 'NONAKTIFKAN_PENGGUNA',
      correlation_id: `USR-STS-${userId}`,
      sebelum: { status: target.status },
      sesudah: { status: newStatus },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      batch.update(workspaceDocRef('staffUsers', userId), { status: newStatus });
      batch.set(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.UPDATE, `${SHARED_COLLECTIONS.staffUsers}/${userId}`, err);
      });
    }
  };

  const resetUserPassword = (userId: string): { success: boolean; message: string } => {
    const target = users.find(u => u.user_id === userId);
    if (!target) return { success: false, message: 'Pengguna tidak ditemukan' };

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-PWD-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PENGGUNA',
      entitas_id: userId,
      aksi: 'RESET_PASSWORD_PENGGUNA',
      correlation_id: `PWD-RST-${userId}`,
      sebelum: null,
      sesudah: { action: 'Temporary password issued via secure notification' },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      void setDoc(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit })).catch((err) => {
        logFirestoreWriteError(OperationType.CREATE, `${SHARED_COLLECTIONS.auditLogs}/${newAudit.log_id}`, err);
      });
    }

    return { 
      success: true, 
      message: `Kata sandi ${target.nama_lengkap} berhasil di-reset ke default ("PLN@2026")` 
    };
  };

  // Permission Configuration Actions
  const updateRolePermission = (role: UserRole, permissionKey: string, allowed: boolean) => {
    const nextPermissions: Record<UserRole, Record<string, boolean>> = {
      ...rolePermissions,
      [role]: {
        ...rolePermissions[role],
        [permissionKey]: allowed
      }
    };
    setRolePermissions(nextPermissions);

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-PERM-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PERMISSION',
      entitas_id: `${role}:${permissionKey}`,
      aksi: allowed ? 'BERIKAN_HAK_AKSES' : 'CABUT_HAK_AKSES',
      correlation_id: `PERM-${role}-${permissionKey}`,
      sebelum: { role, permissionKey, status: !allowed },
      sesudah: { role, permissionKey, status: allowed },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      batch.set(workspaceDocRef('config', 'rolePermissions'), {
        permissions: nextPermissions,
        updatedAt: serverTimestamp(),
      });
      batch.set(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, `${SHARED_COLLECTIONS.config}/rolePermissions`, err);
      });
    }
  };

  const updateUserCustomPermission = (userId: string, permissionKey: string, allowed: boolean) => {
    const target = users.find(u => u.user_id === userId);
    const nextCustom = {
      ...(target?.custom_permissions || {}),
      [permissionKey]: allowed,
    };
    setUsers(prev => prev.map(u => {
      if (u.user_id === userId) {
        return {
          ...u,
          custom_permissions: nextCustom
        };
      }
      return u;
    }));

    if (user?.uid && target) {
      void updateDoc(workspaceDocRef('staffUsers', userId), {
        custom_permissions: nextCustom,
      }).catch((err) => {
        logFirestoreWriteError(OperationType.UPDATE, `${SHARED_COLLECTIONS.staffUsers}/${userId}`, err);
      });
    }
  };

  const resetPermissionsToDefault = () => {
    setRolePermissions(INITIAL_ROLE_PERMISSIONS);
    setUsers(INITIAL_USERS);

    const nowTime = `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
    const newAudit: AuditLog = {
      log_id: `LOG-PERM-RST-${Date.now().toString().slice(-4)}`,
      aktor_sistem: `${currentRole} (Admin/User Mgmt)`,
      entitas: 'PERMISSION',
      entitas_id: 'ALL_ROLES',
      aksi: 'RESET_MATRIKS_PERMISSION_DEFAULT',
      correlation_id: `PERM-RST-ALL`,
      sebelum: null,
      sesudah: { status: 'RESET_TO_PLN_STANDARD' },
      waktu: `2026-10-20 ${nowTime}`
    };
    setAuditLogs(prev => [newAudit, ...prev]);

    if (user?.uid) {
      const batch = writeBatch(db);
      batch.set(workspaceDocRef('config', 'rolePermissions'), {
        permissions: INITIAL_ROLE_PERMISSIONS,
        updatedAt: serverTimestamp(),
      });
      for (const u of INITIAL_USERS) {
        batch.set(workspaceDocRef('staffUsers', u.user_id), stripUndefined({ ...u }));
      }
      batch.set(workspaceDocRef('auditLogs', newAudit.log_id), stripUndefined({ ...newAudit }));
      void batch.commit().catch((err) => {
        logFirestoreWriteError(OperationType.WRITE, `${SHARED_COLLECTIONS.config}/rolePermissions`, err);
      });
    }
  };

  const hasPermission = (permissionKey: string, role?: UserRole, userId?: string): boolean => {
    const checkRole = role || currentRole;
    if (userId) {
      const targetUser = users.find(u => u.user_id === userId);
      if (targetUser?.custom_permissions && typeof targetUser.custom_permissions[permissionKey] === 'boolean') {
        return targetUser.custom_permissions[permissionKey];
      }
    }
    return !!rolePermissions[checkRole]?.[permissionKey];
  };

  // Reset shared Firestore workspace simulation state to default
  const resetDataToDefault = () => {
    setPelangganList(INITIAL_PELANGGAN);
    setTagihanList(INITIAL_TAGIHAN);
    setPembayaranList(INITIAL_PEMBAYARAN);
    setSettlementList(INITIAL_SETTLEMENT);
    setMutasiBankList(INITIAL_MUTASI_BANK);
    setRekonsiliasiList(INITIAL_DETAIL_REKONSILIASI);
    setKasusSelisihList(INITIAL_KASUS_SELISIH);
    setJurnalList(INITIAL_JURNAL);
    setAuditLogs(INITIAL_AUDIT_LOG);
    setUsers(INITIAL_USERS);
    setRolePermissions(INITIAL_ROLE_PERMISSIONS);
    setSelectedTrxId('TRX-003');
    setSelectedKasusId('KAS-001');
    setActivePage('aset');

    if (user?.uid) {
      void resetWorkspaceSimulationData().catch((err) => {
        console.error('Reset workspace error:', err);
      });
    }
  };

  return (
    <PPOBContext.Provider
      value={{
        currentRole,
        setCurrentRole,
        activePage,
        setActivePage,
        selectedTrxId,
        setSelectedTrxId,
        selectedKasusId,
        setSelectedKasusId,
        selectedPelangganId,
        setSelectedPelangganId,
        isAuthenticated,
        setIsAuthenticated,
        login,
        logout,
        currentUser,
        banks,
        pelangganList,
        tagihanList,
        pembayaranList,
        settlementList,
        mutasiBankList,
        rekonsiliasiList,
        kasusSelisihList,
        jurnalList,
        auditLogs,
        users,
        permissionItems,
        rolePermissions,
        addUser,
        updateUser,
        deleteUser,
        toggleUserStatus,
        resetUserPassword,
        updateRolePermission,
        updateUserCustomPermission,
        resetPermissionsToDefault,
        hasPermission,
        findPelangganWithTagihan,
        processPayment,
        runReconciliation,
        approveInvestigation,
        completeDiscrepancyTransfer,
        updateKasusProposal,
        postJournals,
        resetDataToDefault,
        isDarkMode,
        toggleDarkMode
      }}
    >
      {children}
    </PPOBContext.Provider>
  );

};

export const usePPOB = () => {
  const context = useContext(PPOBContext);
  if (!context) {
    throw new Error('usePPOB must be used within a PPOBProvider');
  }
  return context;
};
