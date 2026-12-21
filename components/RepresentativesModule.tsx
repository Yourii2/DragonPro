// آخر تحديث: 2026-02-11 (إصدار 1.0.4)
import React, { useState, useEffect } from 'react';
import { Users, Box, FileText, Search, UserCheck, RefreshCcw, Edit, Trash2, Eye, X, Save, PlusCircle, MinusCircle, Play, Square, Wallet, ShoppingCart, PackageCheck, PackageX, RefreshCw, LayoutGrid, List, ArrowUp, ArrowDown } from 'lucide-react';
import Swal from 'sweetalert2';
import * as ExcelJS from 'exceljs';

import { API_BASE_PATH } from '../services/apiConfig';
import CustomSelect from './CustomSelect';
import { PrintableOrders } from './PrintableOrderCard';
import { formatLocalDate, getFirstDayOfMonth, getDaysAgo } from '../services/dateUtils';

// ------------------------------------------
// --- Helpers for Print Close Report ---
const _toNum = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const _parseNumeric = (v: any) => {
  if (v === null || typeof v === 'undefined') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v || '').trim();
  if (s === '') return 0;
  const map: Record<string, string> = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
  };
  s = s.split('').map(ch => map[ch] || ch).join('').replace(/[\s,]+/g, '').replace(/[^0-9.\-]+/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

const computePieces = (order: any) => {
  const status = String(order?.status || order?.order_status || '').toLowerCase();
  if (status === 'returned' || status === 'full_return') return 0;
  const items = order.products || order.order_items || order.items || [];
  if (Array.isArray(items) && items.length > 0) return items.reduce((s: number, p: any) => s + _toNum(p.quantity ?? p.qty ?? 0), 0);
  return _toNum(order.pieces_count) || _toNum(order.total_pieces) || 0;
};

const computeOrderValueWithoutShipping = (order: any) => {
  const items = order?.products || order?.items || order?.order_items || [];
  if (items && Array.isArray(items) && items.length > 0) {
    let sum = 0;
    items.forEach((item: any) => {
      const p = parseFloat(item.price_per_unit || item.price) || 0;
      const q = Number(item.quantity || item.qty) || 0;
      sum += p * q;
    });
    return sum;
  }
  return (parseFloat(order?.total_amount) || 0) - (parseFloat(order?.shipping_fees) || 0);
};

const computeReturnedPieces = (order: any) => {
  const directVal = _toNum(order?.returned_pieces) || _toNum(order?.returned_pieces_fallback);
  if (directVal > 0) return directVal;
  const status = String(order?.status || order?.order_status || '').toLowerCase();
  if (status === 'returned' || status === 'full_return') {
    const items = order.products || order.order_items || order.items || [];
    if (Array.isArray(items) && items.length > 0) {
      const fromItems = items.reduce((s: number, p: any) => s + _toNum(p.quantity ?? p.qty ?? 0), 0);
      if (fromItems > 0) return fromItems;
    }
    return _toNum(order?.pieces_count) || _toNum(order?.total_pieces) || 0;
  }
  const items = order.products || order.order_items || order.items || [];
  if (Array.isArray(items) && items.length > 0) {
    return items.reduce((s: number, p: any) => s + _toNum(p.returned_quantity ?? p.returnedPieces ?? 0), 0);
  }
  return 0;
};

const computeReturnedOrderValue = (order: any) => {
  const status = String(order?.status || order?.order_status || '').toLowerCase();
  const items = order.products || order.order_items || order.items || [];
  if (Array.isArray(items) && items.length > 0) {
    let returnedVal = 0;
    let foundAnyRq = false;
    items.forEach((item: any) => {
      const rq = _toNum(item.returned_quantity ?? item.returnedPieces ?? 0);
      if (rq > 0) foundAnyRq = true;
      const p = _parseNumeric(item.price_per_unit ?? item.price ?? 0);
      returnedVal += rq * p;
    });
    if (foundAnyRq && returnedVal > 0) return returnedVal;
  }
  if (status === 'returned' || status === 'full_return') {
    return computeOrderValueWithoutShipping(order);
  }
  return Math.max(_toNum(order?.returned_value), _toNum(order?.returned_value_fallback), 0);
};

const computeDeliveredNetPieces = (order: any) => {
  const status = String(order?.status || order?.order_status || '').toLowerCase();
  if (status === 'returned' || status === 'full_return') return 0;
  return computePieces(order);
};
const computeDeliveredNetValue = (order: any) => {
  const status = String(order?.status || order?.order_status || '').toLowerCase();
  if (status === 'returned' || status === 'full_return') return 0;
  return computeOrderValueWithoutShipping(order);
};

const balanceLabel = (bal: number) => (bal > 0 ? 'له' : bal < 0 ? 'عليه' : '');

const isOrderPartialReturnInReturnedList = (order: any) => {
  const st = String(order?.status || order?.order_status || order?.journal_status || '').toLowerCase();
  if (st === 'partial_return' || st === 'partial' || st === 'returned_with_rep') return true;
  if (computeDeliveredNetPieces(order) > 0) return true;
  if (computePieces(order) > 0) return true;
  return false;
};

const computeActiveOrderDisplayValue = (order: any) => {
  const st = String(order?.status || order?.order_status || order?.journal_status || '').toLowerCase();
  if (st === 'returned_with_rep') {
    const rv = _toNum(order?.returned_value || order?.returned_value_fallback || 0);
    if (rv > 0) return rv;
    return computeOrderValueWithoutShipping(order);
  }
  return computeOrderValueWithoutShipping(order);
};
// ------------------------------------------

interface RepresentativesModuleProps {
  initialView?: string;
}
// ... (باقي الكود بتاعك زي ما هو بدون تعديل) ...

const RepresentativesModule: React.FC<RepresentativesModuleProps> = ({ initialView }) => {
  const [view, setView] = useState<'list' | 'custody' | 'transactions' | 'rep-cycle' | 'rep-performance'>(
    initialView === 'custody'
      ? 'custody'
      : initialView === 'transactions'
        ? 'transactions'
        : initialView === 'rep-cycle'
          ? 'rep-cycle'
          : initialView === 'rep-performance'
            ? 'rep-performance'
            : 'list'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRep, setEditingRep] = useState<any>(null);
  const [formData, setFormData] = useState({ name: '', phone: '', insurance_paid: false, insurance_amount: '' });
  const [representatives, setRepresentatives] = useState<any[]>([]);
  const [repAssignedOrders, setRepAssignedOrders] = useState<any[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<number | null>(null);
  const currencySymbol = 'ج.م';
  const [repTransactions, setRepTransactions] = useState<any[]>([]);
  const [paymentForm, setPaymentForm] = useState<{ amount: string; type: 'payment' | 'fine' | 'settlement'; direction: 'in' | 'out'; treasuryId: string; note: string }>({ amount: '', type: 'payment', direction: 'in', treasuryId: '', note: '' });
  const [treasuries, setTreasuries] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [userDefaults, setUserDefaults] = useState<any>(null);
  const canAccessInsuranceTreasury = treasuries.some((treasury: any) => (treasury?.name || treasury?.title) === 'تأمين المناديب');

  // ─── تدقيق ومطابقة أرصدة المناديب ───
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditData, setAuditData] = useState<any[]>([]);

  const handleOpenAuditModal = async () => {
    setIsAuditModalOpen(true);
    setAuditLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=users&action=auditAndReconcileReps`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setAuditData(json.data);
      } else {
        setAuditData([]);
      }
    } catch (e) {
      console.error('Audit fetch error', e);
    } finally {
      setAuditLoading(false);
    }
  };

  const todayISO = formatLocalDate();
  const [perfMode, setPerfMode] = useState<'date' | 'day' | 'week' | 'month' | 'year'>('month');
  const [perfDate, setPerfDate] = useState<string>(todayISO);
  const [perfMonth, setPerfMonth] = useState<string>(todayISO.slice(0, 7));

  const [companySettings, setCompanySettings] = useState<any>({
    name: localStorage.getItem('Dragon_company_name') || 'اسم الشركة',
    phone: localStorage.getItem('Dragon_company_phone') || '',
    address: localStorage.getItem('Dragon_company_address') || '',
    terms: localStorage.getItem('Dragon_company_terms') || '',
    logo: localStorage.getItem('Dragon_company_logo') || null
  });

  useEffect(() => {
    (async () => {
      try {
        const resp = await fetch(`${API_BASE_PATH}/get_settings.php`);
        const jr = await resp.json().catch(() => null);
        if (jr && jr.success && jr.data) {
          const s = jr.data;
          setCompanySettings((prev: any) => ({
            ...prev,
            name: s.company_name || prev.name,
            phone: s.company_phone || prev.phone,
            address: s.company_address || prev.address,
            terms: s.company_terms || prev.terms,
            logo: s.company_logo_url || s.company_logo || prev.logo
          }));
          if (s.waybill_template) {
            localStorage.setItem('Dragon_waybill_template', String(s.waybill_template));
          }
        }
      } catch (e) { }
    })();
  }, []);
  const [perfYear, setPerfYear] = useState<string>(String(new Date().getFullYear()));
  const [perfRepId, setPerfRepId] = useState<string>('all');
  const [perfLoading, setPerfLoading] = useState(false);
  const [perfRows, setPerfRows] = useState<any[]>([]);
  const [perfTop10, setPerfTop10] = useState<any[]>([]);

  // ─── يوميات المندوب ───
  const [journalFrom, setJournalFrom] = useState<string>(todayISO);
  const [journalTo, setJournalTo] = useState<string>(todayISO);
  const [journalRepId, setJournalRepId] = useState<number | 'all' | null>('all');
  const [journalOnlyOpen, setJournalOnlyOpen] = useState(false);
  const [repJournalLoading, setRepJournalLoading] = useState(false);
  const [repJournalRows, setRepJournalRows] = useState<any[]>([]);
  const [expandedJournalIds, setExpandedJournalIds] = useState<Set<number>>(new Set());

  // ─── ملخص الفترة (تم نقله من SalesDailyClose) ───
  const parseNumeric = (v: any) => {
    if (v === null || typeof v === 'undefined') return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = String(v || '').trim();
    if (s === '') return 0;
    const map: Record<string, string> = {
      '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
      '۰': '0', '۱': '1', '۲': '3', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
    };
    s = s.split('').map(ch => map[ch] || ch).join('');
    s = s.replace(/[\s,]+/g, '');
    s = s.replace(/[^0-9.\-]+/g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  };
  const money = (n: number) => toNum(n).toLocaleString();

  const [periodSummary, setPeriodSummary] = useState<{
    deliveredCount: number;
    deliveredValue: number;
    returnedCount: number;
    returnedValue: number;
    deliveredPieces?: number;
    returnedPieces?: number;
    _delivered_list?: any[];
    _returned_list?: any[];
  } | null>(null);
  const [periodLoading, setPeriodLoading] = useState(false);

  const fetchPeriodSummary = async () => {
    if (journalRepId === null) {
      setPeriodSummary(null);
      return;
    }
    setPeriodLoading(true);
    try {
      const repParam = journalRepId === 'all' ? '' : journalRepId;

      // 1. جلب الإحصائيات الإجمالية بسرعة فائقة
      const statsUrl = `${API_BASE_PATH}/api.php?module=reports&action=getOrderStats&start_date=${journalFrom}&end_date=${journalTo}&rep_id=${repParam}`;
      const statsRes = await fetch(statsUrl).then(r => r.json()).catch(() => ({ success: false, data: null }));

      if (statsRes.success && statsRes.data?.totals) {
        const t = statsRes.data.totals;
        setPeriodSummary({
          deliveredCount: t.delivered_orders || 0,
          deliveredValue: t.delivered_amount || 0,
          returnedCount: t.returned_orders || 0,
          returnedValue: t.returned_amount || 0,
          deliveredPieces: t.delivered_pieces || 0,
          returnedPieces: t.returned_pieces || 0
        });
      } else {
        setPeriodSummary({ deliveredCount: 0, deliveredValue: 0, returnedCount: 0, returnedValue: 0 });
      }
    } catch (e) {
      console.error('Failed to fetch period summary', e);
      setPeriodSummary({ deliveredCount: 0, deliveredValue: 0, returnedCount: 0, returnedValue: 0 });
    } finally {
      setPeriodLoading(false);
    }
  };

  useEffect(() => {
    if (view === 'rep-cycle') {
      if (journalRepId !== null) {
        fetchPeriodSummary();
        loadRepJournal(journalRepId, journalFrom, journalTo);
      } else {
        setPeriodSummary(null);
        setRepJournalRows([]);
      }
    }
  }, [view, journalFrom, journalTo, journalRepId]);

  const setPeriodPreset = (days: number | 'month') => {
    const to = new Date();
    const from = new Date();
    if (days === 'month') {
      from.setDate(1);
    } else {
      from.setDate(to.getDate() - days);
    }
    const f = (d: Date) => formatLocalDate(d);
    setJournalFrom(f(from));
    setJournalTo(f(to));
  };

  const showPeriodDetails = async (type: 'delivered' | 'returned') => {
    if (!periodSummary) return;

    // تحميل تفاصيل الطلبات عند الطلب فقط (Lazy Loading)
    let list: any[] = [];
    if (type === 'delivered' && periodSummary._delivered_list) {
      list = periodSummary._delivered_list;
    } else if (type === 'returned' && periodSummary._returned_list) {
      list = periodSummary._returned_list;
    } else {
      Swal.fire({
        title: 'جارٍ جلب تفاصيل الطلبات...',
        allowOutsideClick: false,
        didOpen: () => { Swal.showLoading(); }
      });
      try {
        const repParam = journalRepId === 'all' ? '' : journalRepId;
        const listUrl = `${API_BASE_PATH}/api.php?module=reports&action=sales&start_date=${journalFrom}&end_date=${journalTo}&rep_id=${repParam}`;
        const listRes = await fetch(listUrl).then(r => r.json()).catch(() => ({ success: false, data: null }));
        const allRecords = listRes.success && listRes.data?.invoiceRecords ? listRes.data.invoiceRecords : [];
        const delList = allRecords.filter((r: any) => r.status === 'delivered');
        const retList = allRecords.filter((r: any) => ['returned', 'full_return', 'partial_return'].includes(r.status));
        setPeriodSummary(prev => prev ? ({ ...prev, _delivered_list: delList, _returned_list: retList }) : null);
        list = type === 'delivered' ? delList : retList;
        Swal.close();
      } catch (e) {
        Swal.fire('خطأ', 'فشل تحميل التفاصيل', 'error');
        return;
      }
    }

    if (list.length === 0) {
      Swal.fire('تنبيه', 'لا توجد طلبات لعرض تفاصيلها في هذه الفترة.', 'info');
      return;
    }

    const html = `
      <div class="max-h-[60vh] overflow-y-auto text-right dir-rtl">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="bg-slate-100 dark:bg-slate-800">
              <th class="p-2 border border-slate-200 dark:border-slate-700">رقم الاوردر</th>
              <th class="p-2 border border-slate-200 dark:border-slate-700">العميل</th>
              <th class="p-2 border border-slate-200 dark:border-slate-700">القطع</th>
              <th class="p-2 border border-slate-200 dark:border-slate-700">القيمة</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((o: any) => `
              <tr class="border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td class="p-2 border border-slate-200 dark:border-slate-700">#${o.order_number || o.id}</td>
                <td class="p-2 border border-slate-200 dark:border-slate-700">${o.customer || o.customer_name || o.name || '-'}</td>
                <td class="p-2 border border-slate-200 dark:border-slate-700 text-center font-bold">${type === 'delivered' ? (o.delivered_pieces || o.pieces || '-') : (o.returned_pieces || '-')}</td>
                <td class="p-2 border border-slate-200 dark:border-slate-700 text-center font-black text-emerald-600 dark:text-emerald-400">
                  ${money(type === 'delivered' ? (o.total || o.delivered_value || 0) : (o.total || o.returned_value || 0))} ج.م
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    Swal.fire({
      title: type === 'delivered' ? 'تفاصيل التسليم للفترة' : 'تفاصيل المرتجع للفترة',
      html,
      width: '800px',
      confirmButtonText: 'إغلاق',
      customClass: {
        container: 'swal-rtl'
      }
    });
  };
  const toggleJournalExpand = (id: number) => setExpandedJournalIds(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const [waybillPrintOrders, setWaybillPrintOrders] = useState<any[] | null>(null);
  // Live stats per journal row (computed on-demand)
  const [journalLiveStats, setJournalLiveStats] = useState<Record<number, any>>({});
  useEffect(() => {
    if (!waybillPrintOrders) return;
    const t = setTimeout(() => {
      window.print();
      setTimeout(() => setWaybillPrintOrders(null), 1200);
    }, 500);
    return () => clearTimeout(t);
  }, [waybillPrintOrders]);

  const parseTxDetails = (details: any) => {
    if (!details) return {};
    if (typeof details === 'object') return details;
    try { return JSON.parse(details); } catch (e) { return {}; }
  };

  const getTxLabel = (type: string, details: any) => {
    const labels: { [key: string]: string } = {
      rep_assignment: 'تسليم عهدة لمندوب',
      rep_payment_in: 'تحصيل من مندوب',
      rep_payment_out: 'دفعة لمندوب',
      rep_settlement: 'تسوية مندوب',
      rep_penalty: 'غرامة على المندوب',
      payment_in: 'تحصيل',
      payment_out: 'صرف'
    };
    const subtype = details?.subtype || '';
    if (subtype && labels[subtype]) return labels[subtype];
    return labels[type] || type || '-';
  } // <-- close getTxLabel

  // enhance getTxLabel to include common transaction types in Arabic
  const getTxLabelEnhanced = (type: string, details: any) => {
    const t = (type || '').toString();
    const map: { [k: string]: string } = {
      sale: 'مبيعات',
      purchase: 'شراء',
      return_in: 'مرتجع من عميل',
      return_out: 'مرتجع لمورد',
      rep_payment_in: 'تحصيل من مندوب',
      rep_payment_out: 'دفعة لمندوب',
      rep_settlement: 'تسوية مندوب',
      rep_penalty: 'غرامة',
      payment_in: 'تحصيل',
      payment_out: 'صرف',
      advance: 'دفع مسبق',
      daily_open: 'بدء يومية',
      daily_close: 'تقفيل يوم',
      settlement: 'تسوية',
      adjustment: 'تسوية',
      transfer: 'نقل',
      expense: 'مصروف'
    };
    const subtype = details?.subtype || '';
    if (subtype && map[subtype]) return map[subtype];
    return map[t] || getTxLabel(type, details) || '-';
  };

  const fetchReps = async () => {
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=users&action=getAllWithBalance`);
      const js = await res.json();
      if (js.success && Array.isArray(js.data)) {
        setRepresentatives(js.data);
      } else {
        setRepresentatives([]);
      }
    } catch (e) {
      console.error('Failed to fetch reps', e);
      setRepresentatives([]);
    }
  };

  useEffect(() => {
    if (['list', 'custody', 'transactions', 'rep-cycle', 'rep-performance'].includes(initialView || '')) {
      setView(initialView as any);
    }

    const fetchTreasuries = async () => {
      try {
        const [tr, ud] = await Promise.all([
          fetch(`${API_BASE_PATH}/api.php?module=treasuries&action=getAll`).then(r => r.json()),
          fetch(`${API_BASE_PATH}/api.php?module=permissions&action=getUserDefaults`).then(r => r.json()).catch(() => ({ success: false }))
        ]);
        const list = (tr && tr.success) ? (tr.data || []) : [];
        const defaults = (ud && ud.success) ? (ud.data || null) : null;
        if (defaults && defaults.default_treasury_id && !defaults.can_change_treasury) setTreasuries(list.filter((t: any) => Number(t.id) === Number(defaults.default_treasury_id)));
        else setTreasuries(list);
        if (defaults && defaults.default_treasury_id && !paymentForm.treasuryId) setPaymentForm(prev => ({ ...prev, treasuryId: String(defaults.default_treasury_id) }));
        if (defaults) setUserDefaults(defaults);
      } catch (e) { console.error('Failed to fetch treasuries', e); }
    };

    const fetchUserDefaults = async () => {
      try {
        const r = await fetch(`${API_BASE_PATH}/api.php?module=permissions&action=getUserDefaults`);
        const jr = await r.json();
        if (jr && jr.success) {
          setUserDefaults(jr.data || null);
          if (jr.data && jr.data.default_treasury_id && !paymentForm.treasuryId) setPaymentForm(prev => ({ ...prev, treasuryId: String(jr.data.default_treasury_id) }));
        }
      } catch (e) { console.error('Failed to fetch user defaults', e); }
    };

    fetchReps();
    fetchTreasuries();
    fetchUserDefaults();
    // fetch warehouses for returns/restock
    const fetchWarehouses = async () => {
      try {
        const r = await fetch(`${API_BASE_PATH}/api.php?module=warehouses&action=getAll`);
        const jr = await r.json();
        if (jr && jr.success) setWarehouses(jr.data || []);
      } catch (e) { console.error('Failed to fetch warehouses', e); }
    };
    fetchWarehouses();
  }, [initialView]);

  const filteredReps = representatives.filter(r =>
    (r.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    String(r.phone || '').includes(searchTerm)
  );

  const toISODate = (d: Date) => formatLocalDate(d);

  const getPerfDateRange = () => {
    const safeDate = (s: string) => {
      const d = new Date(`${s}T00:00:00`);
      return isNaN(d.getTime()) ? new Date() : d;
    };

    if (perfMode === 'date' || perfMode === 'day') {
      const d = safeDate(perfDate);
      const iso = toISODate(d);
      return { startDate: iso, endDate: iso };
    }

    if (perfMode === 'week') {
      const d = safeDate(perfDate);
      const day = d.getDay(); // 0=Sun..6=Sat
      const diffToMonday = (day + 6) % 7; // Monday start
      const start = new Date(d);
      start.setDate(d.getDate() - diffToMonday);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }

    if (perfMode === 'month') {
      const [y, m] = (perfMonth || '').split('-').map(v => Number(v));
      const year = y || new Date().getFullYear();
      const monthIndex = (m ? m - 1 : new Date().getMonth());
      const start = new Date(year, monthIndex, 1);
      const end = new Date(year, monthIndex + 1, 0);
      return { startDate: toISODate(start), endDate: toISODate(end) };
    }

    const y = Number(perfYear) || new Date().getFullYear();
    const start = new Date(y, 0, 1);
    const end = new Date(y, 11, 31);
    return { startDate: toISODate(start), endDate: toISODate(end) };
  };

  const computePerfFromOrders = (orders: any[]) => {
    const safeOrders = Array.isArray(orders) ? orders : [];
    const normalizeStatus = (raw: any) => String(raw || '').trim().toLowerCase();
    const getStatus = (o: any) => normalizeStatus(o?.status || o?.order_status || o?.state || o?.delivery_status || '');

    const deliveredStatuses = new Set(['delivered', 'completed', 'done', 'delivered_final', 'تم التسليم']);
    const returnedStatuses = new Set(['returned', 'return', 'returned_final', 'مرتجع', 'تم الارجاع', 'تم الإرجاع']);
    const withRepStatuses = new Set(['with_rep', 'in_delivery', 'out_for_delivery', 'assigned_to_rep', 'withrep', 'قيد التوصيل']);

    const delivered = safeOrders.filter(o => deliveredStatuses.has(getStatus(o)));
    const returned = safeOrders.filter(o => returnedStatuses.has(getStatus(o)));
    const withRep = safeOrders.filter(o => withRepStatuses.has(getStatus(o)));
    const total = safeOrders.length;
    const totalHandled = delivered.length + returned.length;
    const returnRate = totalHandled > 0 ? Math.round((returned.length / totalHandled) * 100) : 0;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return {
      total,
      delivered: delivered.length,
      returned: returned.length,
      withRep: withRep.length,
      deliveredPct: pct(delivered.length),
      returnedPct: pct(returned.length),
      withRepPct: pct(withRep.length),
      returnRate,
    };
  };

  const toNum = (v: any) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const pickFinalJournalRowsPerDay = (rows: any[]) => {
    const byDate: Record<string, any> = {};
    (Array.isArray(rows) ? rows : []).forEach((row: any) => {
      const dateKey = String(row?.journal_date || '').slice(0, 10);
      if (!dateKey) return;
      const prev = byDate[dateKey];
      if (!prev) {
        byDate[dateKey] = row;
        return;
      }

      const prevSeq = toNum(prev?.session_seq);
      const currSeq = toNum(row?.session_seq);
      if (currSeq > prevSeq) {
        byDate[dateKey] = row;
        return;
      }
      if (currSeq < prevSeq) return;

      const prevTs = new Date(prev?.opened_at || prev?.created_at || prev?.start_time || 0).getTime() || 0;
      const currTs = new Date(row?.opened_at || row?.created_at || row?.start_time || 0).getTime() || 0;
      if (currTs >= prevTs) byDate[dateKey] = row;
    });
    return Object.values(byDate);
  };

  const computePerfFromJournalRows = (rows: any[]) => {
    // 1. Sort journals chronologically to find the final 'in custody' state, while summing all transactions
    const sortedRows = [...rows].sort((a, b) => {
      const tsA = new Date(a.opened_at || a.created_at || a.journal_date || 0).getTime();
      const tsB = new Date(b.opened_at || b.created_at || b.journal_date || 0).getTime();
      let diff = tsA - tsB;
      if (diff === 0) {
        diff = toNum(a.session_seq) - toNum(b.session_seq);
      }
      return diff;
    });

    const totals = sortedRows.reduce((acc: any, row: any) => {
      const delivered = toNum(row?.delivered_orders_count ?? row?.deliveredCount ?? 0);
      const returned = toNum(row?.returned_orders_count ?? row?.returnedCount ?? 0);

      acc.delivered += delivered;
      acc.returned += returned;
      return acc;
    }, { delivered: 0, returned: 0, withRep: 0, total: 0 });

    if (sortedRows.length > 0) {
      const latestRow = sortedRows[sortedRows.length - 1];
      totals.withRep = toNum(latestRow?.active_orders_count ?? 0) + toNum(latestRow?.deferred_orders_count ?? latestRow?.deferredCount ?? 0);
    }

    // total received MUST mathematically equal what they accomplished + what's still with them
    totals.total = totals.delivered + totals.returned + totals.withRep;

    const totalHandled = totals.delivered + totals.returned;
    const returnRate = totalHandled > 0 ? Math.round((totals.returned / totalHandled) * 100) : 0;
    const pct = (n: number) => (totals.total > 0 ? Math.round((n / totals.total) * 100) : 0);

    return {
      total: totals.total,
      delivered: totals.delivered,
      returned: totals.returned,
      withRep: totals.withRep,
      deliveredPct: pct(totals.delivered),
      returnedPct: pct(totals.returned),
      withRepPct: pct(totals.withRep),
      returnRate,
    };
  };

  const fetchPerformanceReport = async () => {
    if (!Array.isArray(representatives) || representatives.length === 0) {
      setPerfRows([]);
      setPerfTop10([]);
      return;
    }

    const { startDate, endDate } = getPerfDateRange();
    const isInRange = (order: any) => {
      const raw = order?.created_at || order?.createdAt || order?.date || order?.order_date || null;
      if (!raw) return false;
      const d = new Date(raw);
      if (isNaN(d.getTime())) return false;
      const from = new Date(`${startDate}T00:00:00`);
      const to = new Date(`${endDate}T23:59:59`);
      return d >= from && d <= to;
    };

    const buildRepOrdersUrl = (repId: number) => {
      const params = new URLSearchParams({
        module: 'orders',
        action: 'getByRep',
        rep_id: String(repId),
        start_date: startDate,
        end_date: endDate,
        from: startDate,
        to: endDate,
        date_from: startDate,
        date_to: endDate,
      });
      return `${API_BASE_PATH}/api.php?${params.toString()}`;
    };

    const buildRepJournalUrl = (repId: number) => {
      const params = new URLSearchParams({
        module: 'sales',
        action: 'getRepDailyJournal',
        rep_id: String(repId),
        from: startDate,
        to: endDate,
      });
      return `${API_BASE_PATH}/api.php?${params.toString()}`;
    };

    setPerfLoading(true);
    try {
      const reps = representatives.slice();
      const rows = await Promise.all(
        reps.map(async (rep: any) => {
          const repId = Number(rep.id);
          if (!repId) return { repId: rep.id, repName: rep.name || '-', ...computePerfFromOrders([]) };

          try {
            const journalRes = await fetch(buildRepJournalUrl(repId));
            const journalJs = await journalRes.json();
            const journalRows = (journalJs && journalJs.success && Array.isArray(journalJs.data)) ? journalJs.data : [];

            let perf: any;
            const hasJournalData = journalRows.some((row: any) =>
              toNum(row?.total_orders_count ?? row?.orders_count ?? 0) > 0 ||
              toNum(row?.delivered_orders_count ?? row?.deliveredCount ?? 0) > 0 ||
              toNum(row?.returned_orders_count ?? row?.returnedCount ?? 0) > 0 ||
              toNum(row?.deferred_orders_count ?? row?.deferredCount ?? 0) > 0
            );

            if (hasJournalData) {
              perf = computePerfFromJournalRows(journalRows);
            } else {
              const ordersRes = await fetch(buildRepOrdersUrl(repId));
              const ordersJs = await ordersRes.json();
              const serverOrders = (ordersJs && ordersJs.success && Array.isArray(ordersJs.data)) ? ordersJs.data : [];
              const strictRangeOrders = serverOrders.filter(isInRange);
              const ordersForPerf = strictRangeOrders.length > 0 || serverOrders.length === 0
                ? strictRangeOrders
                : serverOrders;
              perf = computePerfFromOrders(ordersForPerf);
            }

            return { repId, repName: rep.name || `مندوب ${repId}`, ...perf };
          } catch (e) {
            console.error('Failed to fetch rep performance row', repId, e);
            return { repId, repName: rep.name || `مندوب ${repId}`, ...computePerfFromOrders([]) };
          }
        })
      );

      rows.sort((a, b) => (b.delivered - a.delivered) || (a.returnRate - b.returnRate));
      setPerfRows(rows);
      setPerfTop10(rows.slice(0, 10));
    } finally {
      setPerfLoading(false);
    }
  };

  const handleOpenModal = (rep: any = null) => {
    if (rep) {
      setEditingRep(rep);
      setFormData({ name: rep.name || '', phone: rep.phone || '', insurance_paid: !!rep.insurance_paid, insurance_amount: rep.insurance_amount ? String(rep.insurance_amount) : '' });
    } else {
      setEditingRep(null);
      setFormData({ name: '', phone: '', insurance_paid: false, insurance_amount: '' });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    (async () => {
      try {
        if (editingRep) {
          const insurancePaid = formData.insurance_paid;
          const insuranceAmount = insurancePaid ? Number(formData.insurance_amount || 0) : 0;
          if (!Number.isFinite(insuranceAmount) || insuranceAmount < 0) {
            Swal.fire('قيمة غير صحيحة', 'يرجى إدخال مبلغ تأمين صحيح لا يقل عن صفر.', 'warning');
            return;
          }
          const res = await fetch(`${API_BASE_PATH}/api.php?module=users&action=updateRepresentativeInsurance`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: editingRep.id,
              name: formData.name,
              phone: formData.phone,
              insurance_paid: insurancePaid ? 1 : 0,
              insurance_amount: insuranceAmount
            })
          });
          const raw = await res.text();
          let js: any = null;
          try { js = JSON.parse(raw); } catch (e) { console.error('Save rep raw response (update):', raw); Swal.fire('خطأ في الخادم', raw.substring(0, 1000), 'error'); return; }
          if (js.success) {
            await fetchReps();
            setIsModalOpen(false);
            Swal.fire('تم الحفظ', 'تم تحديث بيانات المندوب بنجاح.', 'success');
          } else Swal.fire('فشل الحفظ', js.message || 'فشل تحديث المندوب', 'error');
        } else {
          // Default permissions: only update order status
          const defaultPerms = JSON.stringify({ update_order_status: true });
          const payload: any = { name: formData.name, phone: formData.phone, role: 'representative', permissions: defaultPerms, insurance_paid: formData.insurance_paid ? 1 : 0, insurance_amount: formData.insurance_paid ? Number(formData.insurance_amount || 0) : 0 };
          const res = await fetch(`${API_BASE_PATH}/api.php?module=users&action=create`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          const raw = await res.text();
          let js: any = null;
          try { js = JSON.parse(raw); } catch (e) { console.error('Save rep raw response (create):', raw); Swal.fire('خطأ في الخادم', raw.substring(0, 1000), 'error'); return; }
          if (js.success) {
            // server may return created record in js.data or insert_id
            // إضافة معاملة مالية في خزينة تأمين المناديب إذا تم دفع التأمين
            if (formData.insurance_paid && Number(formData.insurance_amount) > 0) {
              await createInsuranceTransaction(js.data?.id || js.insert_id, Number(formData.insurance_amount));
            }
            await fetchReps();
            setIsModalOpen(false);
            Swal.fire('تم الحفظ', 'تم إضافة مندوب جديد.', 'success');
          } else Swal.fire('فشل الحفظ', js.message || 'فشل إضافة المندوب', 'error');
        }
      } catch (err) {
        console.error('Save rep error', err);
        Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error');
      }
    })();
  };

  const handleDelete = (repId: number) => {
    const rep = representatives.find(r => r.id === repId);
    if (!rep) return;

    const repInsuranceAmount = Number(rep.insurance_amount ?? 0);
    const repInsurancePaid = !!rep.insurance_paid;
    if ((repInsurancePaid && repInsuranceAmount > 0) || repInsuranceAmount > 0) {
      Swal.fire({
        icon: 'error',
        title: 'عملية مرفوضة',
        text: `لا يمكن حذف المندوب "${rep.name}" لأن لديه تأمين بقيمة ${repInsuranceAmount.toLocaleString()} ${currencySymbol}. يجب تصفية/تسوية حسابه أولاً.`,
        confirmButtonText: 'موافق',
      });
      return;
    }

    const repBalance = Number(rep.balance ?? 0);
    if (!Number.isFinite(repBalance)) {
      Swal.fire({
        icon: 'error',
        title: 'عملية مرفوضة',
        text: `لا يمكن حذف المندوب "${rep.name}" لأن رصيده غير معروف.`,
        confirmButtonText: 'موافق',
      });
      return;
    }
    if (Math.abs(repBalance) > 0.000001) {
      Swal.fire({
        icon: 'error',
        title: 'عملية مرفوضة',
        text: `لا يمكن حذف المندوب "${rep.name}" لأن حسابه غير صفري. الرصيد الحالي: ${repBalance.toLocaleString()} ${currencySymbol}. يجب تصفية/تسوية حسابه أولاً.`,
        confirmButtonText: 'موافق',
      });
      return;
    }

    Swal.fire({
      title: 'تأكيد الحذف',
      text: `هل أنت متأكد من حذف المندوب "${rep.name}"؟`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'نعم، احذفه',
      cancelButtonText: 'إلغاء'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          const res = await fetch(`${API_BASE_PATH}/api.php?module=users&action=delete`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: repId }) });
          const js = await res.json();
          if (js.success) {
            setRepresentatives(prev => prev.filter(r => r.id !== repId));
            Swal.fire('تم الحذف!', `تم حذف المندوب "${rep.name}" بنجاح.`, 'success');
          } else Swal.fire('فشل الحذف', js.message || 'فشل حذف المندوب', 'error');
        } catch (err) { console.error('Delete rep error', err); Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error'); }
      }
    });
  };

  const openSettle = async (rep: any) => {
    if (!rep) return;
    if (!canAccessInsuranceTreasury) {
      return Swal.fire('غير مصرح', 'تسوية حساب المندوب متاحة فقط للمستخدم الذي لديه صلاحية الوصول إلى خزينة تأمين المناديب.', 'warning');
    }

    const repId = Number(rep.id);
    const repName = rep.name || `مندوب ${repId}`;
    const insuranceAmount = Math.max(0, Number(rep.insurance_amount || 0));

    let liveBalance = Number(rep.balance || 0);
    try {
      const txRes = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=getByRelated&related_to_type=rep&related_to_id=${repId}`);
      const txJs = await txRes.json();
      if (txJs && txJs.success && Array.isArray(txJs.data)) {
        liveBalance = txJs.data.reduce((sum: number, tx: any) => sum + Number(tx.amount || 0), 0);
      }
    } catch (e) {
      console.error('Failed to load live rep balance for settlement', e);
    }

    const netAfterInsurance = liveBalance + insuranceAmount;
    const beforeSettlementLabel = liveBalance === 0
      ? `0 ${currencySymbol}`
      : `${Math.abs(liveBalance).toLocaleString()} ${currencySymbol} ${liveBalance > 0 ? 'له قبل التصفية' : 'عليه قبل التصفية'}`;
    const netLabel = netAfterInsurance === 0
      ? `0 ${currencySymbol}`
      : `${Math.abs(netAfterInsurance).toLocaleString()} ${currencySymbol} ${netAfterInsurance > 0 ? 'له بعد احتساب التأمين' : 'عليه بعد احتساب التأمين'}`;

    const treasuryOptions = treasuries
      .map((t: any) => `<option value="${String(t.id)}">${String(t.name || t.title || `خزينة ${t.id}`)}</option>`)
      .join('');
    const fallbackTreasuryId = String(paymentForm.treasuryId || userDefaults?.default_treasury_id || treasuries?.[0]?.id || '');

    const setupResult = await Swal.fire({
      title: 'تسوية / تصفية حساب المندوب',
      width: 720,
      html: `
        <div style="text-align:right;line-height:1.9;font-size:14px">
          <div><b>اسم المندوب:</b> ${repName}</div>
          <div><b>مبلغ التأمين:</b> ${insuranceAmount.toLocaleString()} ${currencySymbol}</div>
          <div><b>حساب المندوب:</b> ${Math.abs(liveBalance).toLocaleString()} ${currencySymbol} ${liveBalance > 0 ? 'له' : liveBalance < 0 ? 'عليه' : ''}</div>
          <div><b>الحساب الحالي بعد احتساب التأمين:</b> ${Math.abs(netAfterInsurance).toLocaleString()} ${currencySymbol} ${netAfterInsurance > 0 ? 'له' : netAfterInsurance < 0 ? 'عليه' : ''}</div>
          <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#f8fafc"><b>قبل التصفية:</b> ${beforeSettlementLabel}</div>
          <div style="margin-top:6px;padding:8px 10px;border-radius:8px;background:#f1f5f9"><b>الصافي النهائي:</b> ${netLabel}</div>
          <div style="margin-top:12px">
            <label for="rep_settle_treasury" style="display:block;margin-bottom:6px"><b>اختر الخزينة</b></label>
            <select id="rep_settle_treasury" class="swal2-select" style="width:100%">
              <option value="">-- اختر الخزينة --</option>
              ${treasuryOptions}
            </select>
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'تنفيذ التسوية',
      cancelButtonText: 'إلغاء',
      didOpen: () => {
        const select = document.getElementById('rep_settle_treasury') as HTMLSelectElement | null;
        if (select && fallbackTreasuryId) select.value = fallbackTreasuryId;
      },
      preConfirm: () => {
        const select = document.getElementById('rep_settle_treasury') as HTMLSelectElement | null;
        const treasuryId = select?.value || '';
        const hasCashMovement = netAfterInsurance !== 0;
        if (hasCashMovement && !treasuryId) {
          Swal.showValidationMessage('يرجى اختيار الخزينة أولاً');
          return false;
        }
        return { treasuryId };
      }
    });

    if (!setupResult.isConfirmed) return;

    const treasuryIdRaw = String(setupResult.value?.treasuryId || '');
    const treasuryId = treasuryIdRaw ? Number(treasuryIdRaw) : null;
    const selectedTreasury = treasuries.find((t: any) => Number(t.id) === Number(treasuryId));

    const debt = liveBalance < 0 ? Math.abs(liveBalance) : 0;
    const appliedFromInsurance = debt > 0 ? Math.min(insuranceAmount, debt) : 0;
    const remainingDebt = debt - appliedFromInsurance;
    const remainingInsurance = insuranceAmount - appliedFromInsurance;
    const payoutFromTreasury = (liveBalance > 0 ? Math.abs(liveBalance) : 0) + (remainingInsurance > 0 ? remainingInsurance : 0);

    if ((payoutFromTreasury > 0 || remainingDebt > 0) && !selectedTreasury) {
      return Swal.fire('اختر الخزينة', 'تعذر تحديد الخزينة المختارة لتنفيذ التسوية.', 'warning');
    }

    const treasuryBalanceRaw = selectedTreasury?.current_balance
      ?? selectedTreasury?.balance
      ?? selectedTreasury?.amount
      ?? selectedTreasury?.cash
      ?? null;
    const treasuryBalance = treasuryBalanceRaw === null ? null : Number(treasuryBalanceRaw);

    if (payoutFromTreasury > 0 && treasuryBalance !== null && Number.isFinite(treasuryBalance) && treasuryBalance < payoutFromTreasury) {
      return Swal.fire(
        'رصيد الخزينة غير كافٍ',
        `الرصيد المتاح في الخزينة (${treasuryBalance.toLocaleString()} ${currencySymbol}) أقل من المطلوب للدفع (${payoutFromTreasury.toLocaleString()} ${currencySymbol}).`,
        'error'
      );
    }

    if (liveBalance === 0 && insuranceAmount === 0) {
      return Swal.fire('لا توجد تسوية', 'حساب المندوب والتأمين بالفعل صفر.', 'info');
    }

    try {
      const createTx = async (payload: any, failMsg: string) => {
        if (!payload.title && payload.type) payload.title = getTxLabelEnhanced(payload.type, payload.details || {});
        if (!payload.memo) payload.memo = payload.details?.notes || '';
        const res = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const raw = await res.text();
        let js: any = null;
        try { js = JSON.parse(raw); } catch (e) { js = { success: false, message: raw }; }
        if (!js.success) throw new Error(js.message || failMsg);
      };

      if (appliedFromInsurance > 0) {
        await createTx(
          {
            type: 'rep_payment_in',
            related_to_type: 'rep',
            related_to_id: repId,
            amount: appliedFromInsurance,
            treasuryId: null,
            direction: 'in',
            details: { notes: 'خصم من التأمين لتسوية دين المندوب', subtype: 'rep_insurance_apply' }
          },
          'فشل خصم مبلغ من التأمين'
        );
      }

      if (liveBalance > 0) {
        await createTx(
          {
            type: 'rep_settlement',
            related_to_type: 'rep',
            related_to_id: repId,
            amount: Math.abs(liveBalance),
            treasuryId,
            direction: 'out',
            details: { notes: 'تسوية ودفع مستحقات المندوب', subtype: 'rep_settlement', insurance_amount: insuranceAmount }
          },
          'فشل صرف مستحقات المندوب'
        );
      } else if (remainingDebt > 0) {
        await createTx(
          {
            type: 'rep_settlement',
            related_to_type: 'rep',
            related_to_id: repId,
            amount: remainingDebt,
            treasuryId,
            direction: 'in',
            details: { notes: 'تحصيل مديونية المندوب بعد خصم التأمين', subtype: 'rep_settlement', insurance_amount: insuranceAmount }
          },
          'فشل تحصيل مديونية المندوب'
        );
      }

      if (remainingInsurance > 0) {
        await createTx(
          {
            type: 'payment_out',
            related_to_type: 'none',
            related_to_id: null,
            amount: remainingInsurance,
            treasuryId,
            direction: 'out',
            details: { notes: 'رد المتبقي من تأمين المندوب', subtype: 'rep_insurance_return', rep_id: repId }
          },
          'فشل رد المتبقي من التأمين'
        );
      }

      if (insuranceAmount > 0) {
        const updRes = await fetch(`${API_BASE_PATH}/api.php?module=users&action=update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: repId, insurance_paid: 0, insurance_amount: 0 })
        });
        const updRaw = await updRes.text();
        let updJs: any = null;
        try { updJs = JSON.parse(updRaw); } catch (e) { updJs = { success: false, message: updRaw }; }
        if (!updJs.success) throw new Error(updJs.message || 'فشل تحديث التأمين بعد التسوية');
      }

      await fetchReps();
      if (selectedRepId && Number(selectedRepId) === repId) {
        await fetchRepTransactions();
      }

      const deletePrompt = await Swal.fire({
        icon: 'success',
        title: 'تمت التسوية بنجاح',
        text: 'هل تريد حذف المندوب من النظام الآن؟',
        showCancelButton: true,
        confirmButtonText: 'نعم، احذف المندوب',
        cancelButtonText: 'لا، إبقاء المندوب'
      });

      if (deletePrompt.isConfirmed) {
        const delRes = await fetch(`${API_BASE_PATH}/api.php?module=users&action=delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: repId })
        });
        const delJs = await delRes.json();
        if (delJs.success) {
          setRepresentatives(prev => prev.filter((r: any) => Number(r.id) !== repId));
          if (selectedRepId && Number(selectedRepId) === repId) {
            setSelectedRepId(null);
          }
          await Swal.fire('تم الحذف', `تم حذف المندوب "${repName}" بنجاح.`, 'success');
        } else {
          await Swal.fire('تعذر الحذف', delJs.message || 'فشل حذف المندوب بعد التسوية.', 'error');
        }
      }
    } catch (err: any) {
      console.error('Settle rep popup flow error', err);
      Swal.fire('فشل التسوية', err?.message || 'حدث خطأ أثناء تسوية حساب المندوب.', 'error');
    }
  };

  // ─── يوميات المندوب: تحميل و طباعة ───

  const loadRepJournal = async (repId: number | 'all', from: string, to: string) => {
    setRepJournalLoading(true);
    setRepJournalRows([]);
    try {
      const repParam = repId === 'all' ? '' : repId;
      const res = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getRepDailyJournal&rep_id=${repParam}&from=${from}&to=${to}`);
      const js = await res.json();
      if (js.success) {
        setRepJournalRows(js.data || []);
      } else {
        Swal.fire('تنبيه', js.message || 'لا توجد يوميات أو الجدول غير موجود', 'info');
        setRepJournalRows([]);
      }
    } catch (e) {
      console.error('loadRepJournal error', e);
      setRepJournalRows([]);
    } finally {
      setRepJournalLoading(false);
    }
  };

  const _parseJournalOrders = (row: any): Array<{ id: number; order_number: string; source: string }> => {
    try {
      const raw = row.orders_json;
      if (!raw) return [];
      const arr = Array.isArray(raw) ? raw : JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  };

  const _fetchOrdersByIds = async (ids: number[]): Promise<any[]> => {
    if (!ids.length) return [];
    // Use module=sales to avoid orders-module permission restrictions
    const res = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getOrdersByIds&ids=${ids.join(',')}`);
    const js = await res.json();
    return js.success ? (js.data || []) : [];
  };

  const computeJournalLiveStats = async (row: any) => {
    try {
      setJournalLiveStats(prev => ({ ...prev, [row.id]: { loading: true } }));
      const jOrders = _parseJournalOrders(row);
      if (!jOrders || jOrders.length === 0) {
        setJournalLiveStats(prev => ({ ...prev, [row.id]: { loading: false, deliveredCount: 0, deliveredTotal: 0, returnedCount: 0, postponedCount: 0, postponedTotal: 0, oldOrdersCount: 0, todayOrdersCount: 0 } }));
        return;
      }
      const ids = jOrders.map((o: any) => o.id).filter(Boolean);
      const full = await _fetchOrdersByIds(ids);

      let delivered = 0, deliveredVal = 0, returned = 0, postponed = 0, postponedVal = 0;
      full.forEach((o: any) => {
        const status = o.status || o.order_status || '';
        const total = Number(o.total || o.total_amount || 0) || 0;
        if (status === 'delivered') { delivered++; deliveredVal += total; }
        else if (status === 'returned') { returned++; }
        else { postponed++; postponedVal += total; }
      });

      setJournalLiveStats(prev => ({
        ...prev,
        [row.id]: {
          loading: false,
          deliveredCount: delivered,
          deliveredTotal: deliveredVal,
          returnedCount: returned,
          postponedCount: postponed,
          postponedTotal: postponedVal,
          oldOrdersCount: jOrders.filter((o: any) => o.source === 'old').length,
          todayOrdersCount: jOrders.filter((o: any) => o.source === 'today').length
        }
      }));
    } catch (e) {
      console.error('computeJournalLiveStats failed', e);
      setJournalLiveStats(prev => ({ ...prev, [row.id]: { loading: false } }));
    }
  };

  const _toN = (v: any) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const _orderSub = (o: any) => {
    if (Array.isArray(o.products) && o.products.length > 0) {
      return o.products.reduce((s: number, p: any) => {
        const qty = _toN(p.quantity ?? p.qty ?? 0);
        let line = _toN(p.total ?? p.line_total ?? p.total_price ?? 0);
        if (!line) line = _toN(p.price ?? p.price_per_unit ?? 0) * qty;
        return s + line;
      }, 0);
    }
    return _toN(o.total ?? o.total_amount ?? 0);
  };
  const _orderPieces = (o: any) =>
    (o.products || []).reduce((s: number, p: any) => s + _toN(p.quantity ?? p.qty ?? 0), 0);
  const _balLabel = (v: number) => (v > 0 ? 'له' : v < 0 ? 'عليه' : '');

  const printDailyJournalRow = async (row: any) => {
    const repTargetId = row.rep_id || selectedRepId;
    const repName = representatives.find((r: any) => Number(r.id) === Number(repTargetId))?.name || '';
    const dateStr = row.journal_date || new Date().toLocaleDateString();
    const journalOrders = _parseJournalOrders(row);
    const allIds = journalOrders.map(x => x.id).filter(Boolean);

    let fullOrders: any[] = [];
    if (allIds.length > 0) {
      try { fullOrders = await _fetchOrdersByIds(allIds); } catch (_) { }
    }
    const byId: Record<number, any> = {};
    fullOrders.forEach(o => { byId[o.id] = o; });

    const oldIds = new Set(journalOrders.filter(x => x.source === 'old').map(x => x.id));
    const todayIds = new Set(journalOrders.filter(x => x.source === 'today').map(x => x.id));
    const oldOrders = journalOrders.filter(x => x.source === 'old').map(x => byId[x.id] || { id: x.id, orderNumber: x.order_number, order_number: x.order_number, products: [] });
    const todayOrders = journalOrders.filter(x => x.source === 'today').map(x => byId[x.id] || { id: x.id, orderNumber: x.order_number, order_number: x.order_number, products: [] });
    const allOrdersFull = journalOrders.map(x => byId[x.id] || { id: x.id, orderNumber: x.order_number, order_number: x.order_number, products: [] });

    const prevBal = _toN(row.prev_balance ?? 0);
    const oldOrdersValue = _toN(row.old_orders_value ?? 0);
    const oldOrdersCount = _toN(row.opening_orders_count ?? 0);
    const oldPiecesCount = _toN(row.opening_pieces_count ?? 0);
    const sumValue = _toN(row.assigned_value ?? 0);
    const todayPieces = _toN(row.pieces_assigned_count ?? 0);
    const totalOrdersCount = _toN(row.total_orders_count ?? 0);
    const totalPieces = _toN(row.total_pieces_count ?? 0);
    const totalValue = _toN(row.total_orders_value ?? 0);
    const finalBeforePay = _toN(row.final_before_payment ?? 0);
    const paymentAmt = _toN(row.payment_amount ?? 0);
    const paymentAction = row.payment_action || 'collect';
    const afterPay = _toN(row.balance_after_payment ?? 0);
    const paidNow = paymentAction === 'collect' ? paymentAmt : -paymentAmt;
    const localTotalShipping = allOrdersFull.reduce((s: number, o: any) => s + _toN(o.shipping ?? o.shipping_fees ?? 0), 0);

    // Products summary (old + today combined) - Product name and total quantity only
    const summaryMap: Record<string, { name: string; qty: number }> = {};
    allOrdersFull.forEach((o: any) => {
      (o.products || []).forEach((p: any) => {
        const name = (p.name || p.product_name || 'منتج غير محدد').trim();
        if (!summaryMap[name]) summaryMap[name] = { name, qty: 0 };
        summaryMap[name].qty += _toN(p.quantity ?? p.qty ?? 0);
      });
    });
    const prodRows = Object.values(summaryMap);

    const orderRow = (o: any) => {
      const sub = _orderSub(o);
      const ship = _toN(o.shipping ?? o.shipping_fees ?? 0);
      const empVal = o.employee ?? o.employee_name ?? o.assigneeName ?? row.employee ?? '';
      const pgVal = o.page ?? o.page_raw ?? o.page_name ?? o.pageName ?? o.source ?? row.page ?? '';
      return `<tr>
        <td>${o.orderNumber ?? o.order_number ?? o.id ?? ''}</td>
        <td>${o.customerName ?? o.customer_name ?? ''}</td>
        <td>${o.phone ?? o.phone1 ?? ''}</td>
        <td>${o.governorate ?? ''}</td>
        <td>${o.address ?? ''}</td>
        <td>${empVal}</td>
        <td>${pgVal}</td>
        <td>${sub.toLocaleString()}</td>
        <td>${ship.toLocaleString()}</td>
        <td>${(sub + ship).toLocaleString()}</td>
        <td>${o.notes ?? ''}</td>
      </tr>`;
    };

    const colHeaders = `<tr><th>رقم اوردر</th><th>اسم العميل</th><th>الهاتف</th><th>المحافظة</th><th>العنوان</th><th>الموظف</th><th>البيدج</th><th>الإجمالي</th><th>شحن</th><th>الإجمالي الكلي</th><th>ملاحظات</th></tr>`;

    const pageVal = row.page || row.page_number || row.page_no || row.pageName || row.page_name || row.source || '';
    let empDisplay = row.employee || userDefaults?.name || userDefaults?.username || '';
    if (!empDisplay) {
      try {
        const u = JSON.parse(localStorage.getItem('Dragon_user') || '{}');
        empDisplay = u.name || u.username || '';
      } catch (e) { }
    }

    // helper: calc days between a date and now
    const calcDaysAgo = (ds: string | null | undefined): number => {
      if (!ds) return -1;
      try { const d = new Date(String(ds).replace(' ', 'T')); if (isNaN(d.getTime())) return -1; return Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)); } catch { return -1; }
    };
    const fmtDate = (ds: string | null | undefined): string => {
      if (!ds) return '-';
      try { const d = new Date(String(ds).replace(' ', 'T')); if (isNaN(d.getTime())) return '-'; return d.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' }); } catch { return '-'; }
    };

    // old orders table with late-badge
    let oldOrdersTableHtml = '';
    if (oldOrders.length > 0) {
      const oldRows = oldOrders.map((o: any) => {
        const sub = _orderSub(o);
        const ship = _toN(o.shipping ?? o.shipping_fees ?? 0);
        const empVal = o.employee ?? o.employee_name ?? o.assigneeName ?? row.employee ?? '';
        const pgVal = o.page ?? o.page_raw ?? o.page_name ?? o.source ?? row.page ?? '';
        const assignDateRaw = o.assigned_at ?? o.with_rep_at ?? o.rep_assigned_at ?? o.updated_at ?? null;
        const assignDateFormatted = fmtDate(assignDateRaw);
        const daysAgo = calcDaysAgo(assignDateRaw);
        const badge = daysAgo < 0
          ? ''
          : daysAgo >= 3
            ? `<span class="late-badge">⚠️ ${daysAgo} يوم</span>`
            : `<span class="ok-badge">${daysAgo === 0 ? 'اليوم' : daysAgo + ' يوم'}</span>`;
        return `<tr style="${daysAgo >= 3 ? 'background:#fff7f7;' : ''}">
          <td>${o.orderNumber ?? o.order_number ?? o.id ?? ''}</td>
          <td>${o.customerName ?? o.customer_name ?? ''}</td>
          <td>${o.phone ?? o.phone1 ?? ''}</td>
          <td>${o.governorate ?? ''}</td>
          <td>${o.address ?? ''}</td>
          <td>${empVal}</td><td>${pgVal}</td>
          <td>${sub.toLocaleString()}</td>
          <td>${ship.toLocaleString()}</td>
          <td>${(sub + ship).toLocaleString()}</td>
          <td style="text-align:center;">${assignDateFormatted}${badge ? '<br/>' + badge : ''}</td>
          <td>${o.notes ?? ''}</td>
        </tr>`;
      }).join('');
      oldOrdersTableHtml = `
        <h3 style="margin-top:16px;color:#b91c1c;">⚠️ اوردرات نزول (الاوردرات القديمة في عهدة المندوب)</h3>
        <p style="font-size:11px;color:#6b7280;margin:4px 0 8px 0;">الصف باللون الأحمر الفاتح = الأوردر عمره 3 أيام أو أكثر في العهدة</p>
        <table><thead><tr>
          <th>رقم اوردر</th><th>اسم العميل</th><th>الهاتف</th><th>المحافظة</th><th>العنوان</th>
          <th>الموظف</th><th>البيدج</th><th>الإجمالي</th><th>شحن</th><th>الإجمالي الكلي</th>
          <th style="background:#fef2f2;">تاريخ التسليم للمندوب</th><th>ملاحظات</th>
        </tr></thead><tbody>${oldRows}</tbody></table>`;
    }

    // products summary: name + total qty only (sorted alphabetically)
    const sortedProdRows = prodRows.slice().sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const productsSummaryHtml = sortedProdRows.length > 0
      ? `<h3>البضاعة المستلمة — جميع المنتجات (قديم + اليوم)</h3>
         <table><thead><tr><th>المنتج</th><th>إجمالي الكمية</th></tr></thead>
         <tbody>${sortedProdRows.map(r => `<tr><td>${r.name}</td><td style="text-align:center;font-weight:700;">${r.qty}</td></tr>`).join('')}</tbody></table>`
      : '';

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>يومية المندوب</title>
<style>
body{font-family:Arial,Helvetica,'Noto Naskh Arabic',sans-serif;direction:rtl;padding:12px;font-size:12px;}
h1{font-size:18px;text-align:center;margin:0 0 6px 0}
h3{font-size:13px;margin:14px 0 4px;}
.header{display:flex;justify-content:space-between;align-items:center;}
table{width:100%;border-collapse:collapse;margin-top:8px;}
th,td{border:1px solid #333;padding:5px;font-size:11px;text-align:right}
th{background:#eee;}
.late-badge{background:#fee2e2;color:#b91c1c;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;}
.ok-badge{background:#d1fae5;color:#065f46;padding:2px 6px;border-radius:4px;font-size:10px;}
</style></head><body>
<div class="header"><div></div><div style="text-align:center;"><h1>يومية المندوب "${repName}"</h1></div><div></div></div>
<div style="margin-top:8px;font-size:12px;">
  <div style="padding:4px 6px;">التاريخ: <b>${dateStr}</b></div>
  ${empDisplay ? `<div style="padding:4px 6px;margin-top:2px;">الموظف: <b>${empDisplay}</b></div>` : ''}
  ${pageVal ? `<div style="padding:4px 6px;margin-top:2px;">البيدج: <b>${pageVal}</b></div>` : ''}
</div>
<div style="display:flex;gap:12px;align-items:flex-start;margin-top:6px;font-size:12px">
  <div style="flex:1;display:flex;gap:8px;flex-wrap:wrap">
    <div style="flex:1;min-width:150px;padding:6px;border:1px solid #ddd;border-radius:6px">
      <div style="font-weight:700;">الأرصدة القديمة</div>
      <div>قيمة اوردرات قديمة: <b>${oldOrdersValue.toLocaleString()} ج.م</b></div>
      <div>المستحق: <b>${_balLabel(prevBal)} ${Math.abs(prevBal).toLocaleString()} ج.م</b></div>
      <div>الاوردرات: <b>${oldOrdersCount}</b> • قطع: <b>${oldPiecesCount}</b></div>
    </div>
    <div style="flex:1;min-width:150px;padding:6px;border:1px solid #ddd;border-radius:6px">
      <div style="font-weight:700;">تسليم اليوم (المحدد الآن)</div>
      <div>قيمة اوردرات اليوم: <b>${sumValue.toLocaleString()} ج.م</b></div>
      <div>عدد اوردرات: <b>${todayOrders.length}</b> • قطع: <b>${todayPieces}</b></div>
    </div>
    <div style="flex:1;min-width:150px;padding:6px;border:1px solid #ddd;border-radius:6px;background:#f0fdf4">
      <div style="font-weight:700;">المبلغ المدفوع</div>
      <div>النوع: <b>${paymentAction === 'collect' ? 'تحصيل' : 'دفع'}</b></div>
      <div>المبلغ: <b>${paymentAmt.toLocaleString()} ج.م</b></div>
    </div>
    <div style="flex:0 0 160px;padding:6px;border:1px solid #ddd;border-radius:6px;background:#fff5f6">
      <div style="font-weight:700;">الباقي بعد الدفع</div>
      <div style="font-weight:800;font-size:14px">${Math.abs(afterPay).toLocaleString()} ${_balLabel(afterPay)} ج.م</div>
    </div>
</div>
</div>
${todayOrders.length > 0 ? `<h3>اوردرات اليوم (${todayOrders.length})</h3>
<table><thead>${colHeaders}</thead><tbody>${todayOrders.map(orderRow).join('')}</tbody></table>` : ''}
${oldOrdersTableHtml}
${productsSummaryHtml}
</body></html>`;

    const w = window.open('', '_blank', 'toolbar=0,location=0,menubar=0,scrollbars=1,width=960,height=720');
    if (!w) { Swal.fire('تنبيه', 'يرجى السماح بفتح النوافذ المنبثقة', 'warning'); return; }
    w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 500);
  };

  const exportDailyJournalExcel = async (row: any) => {
    const repTargetId = row.rep_id || selectedRepId;
    const repName = representatives.find((r: any) => Number(r.id) === Number(repTargetId))?.name || '';
    const dateStr = row.journal_date || new Date().toLocaleDateString();
    const journalOrders = _parseJournalOrders(row);
    const allIds = journalOrders.map(x => x.id).filter(Boolean);

    let fullOrders: any[] = [];
    if (allIds.length > 0) {
      try { fullOrders = await _fetchOrdersByIds(allIds); } catch (_) { }
    }
    const byId: Record<number, any> = {};
    fullOrders.forEach(o => { byId[o.id] = o; });

    const allOrdersFull = journalOrders.map(x => byId[x.id] || { id: x.id, orderNumber: x.order_number, order_number: x.order_number, products: [] });

    if (allOrdersFull.length === 0) {
      Swal.fire('تنبيه', 'لا توجد اوردرات لتصديرها.', 'info');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'DragonPro';
      const worksheet = workbook.addWorksheet('يومية المندوب', {
        views: [{ rightToLeft: true }]
      });

      worksheet.columns = [
        { header: 'رقم الاوردر', key: 'orderNumber', width: 15 },
        { header: 'اسم العميل', key: 'customerName', width: 25 },
        { header: 'الهاتف', key: 'phone', width: 15 },
        { header: 'المحافظة', key: 'governorate', width: 15 },
        { header: 'العنوان', key: 'address', width: 35 },
        { header: 'الموظف', key: 'employee', width: 20 },
        { header: 'البيدج', key: 'page', width: 20 },
        { header: 'الإجمالي', key: 'subtotal', width: 12 },
        { header: 'الشحن', key: 'shipping', width: 10 },
        { header: 'الإجمالي الكلي', key: 'total', width: 15 },
        { header: 'ملاحظات', key: 'notes', width: 30 }
      ];

      // Style header row
      const headerRow = worksheet.getRow(1);
      headerRow.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      headerRow.height = 30;

      // Add rows
      allOrdersFull.forEach((o: any) => {
        const rowData = worksheet.addRow({
          orderNumber: o.orderNumber ?? o.order_number ?? o.id ?? '',
          customerName: o.customerName ?? o.customer_name ?? '',
          phone: o.phone ?? o.phone1 ?? '',
          governorate: o.governorate ?? '',
          address: o.address ?? '',
          employee: o.employee ?? o.employee_name ?? o.assigneeName ?? o.assigned_to ?? (o.assigned && (o.assigned.name || o.assigned.employee)) ?? repName,
          page: o.page ?? o.page_number ?? o.page_no ?? o.pageNumber ?? o.package_page ?? '',
          subtotal: _orderSub(o),
          shipping: _toN(o.shipping ?? o.shipping_fees ?? o.shippingCost ?? 0),
          total: _orderSub(o) + _toN(o.shipping ?? o.shipping_fees ?? o.shippingCost ?? 0),
          notes: o.notes ?? ''
        });

        rowData.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

        // Style row borders
        rowData.eachCell((cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
        });
      });

      // Generate and download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `rep_journal_${repName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

    } catch (err) {
      console.error(err);
      Swal.fire('خطأ', 'فشل تصدير الإكسيل.', 'error');
    }
  };

  const printDeliveryPermit = async (row: any) => {
    const repTargetId = row.rep_id || selectedRepId;
    const repName = representatives.find((r: any) => Number(r.id) === Number(repTargetId))?.name || '';
    const dateStr = row.journal_date || new Date().toLocaleString('ar-EG');
    const journalOrders = _parseJournalOrders(row);
    const allIds = journalOrders.map(x => x.id).filter(Boolean);

    let fullOrders: any[] = [];
    if (allIds.length > 0) {
      try { fullOrders = await _fetchOrdersByIds(allIds); } catch (_) { }
    }
    const byId: Record<number, any> = {};
    fullOrders.forEach(o => { byId[o.id] = o; });
    const allOrdersFull = journalOrders.map(x => byId[x.id] || { id: x.id, orderNumber: x.order_number, order_number: x.order_number, products: [] });

    // Build products summary map (same as SalesDaily printThermal)
    const summaryMap: Record<string, { name: string; color: string; size: string; qty: number }> = {};
    allOrdersFull.forEach((o: any) => {
      (o.products || []).forEach((p: any) => {
        const key = `${p.name || ''}||${p.color || ''}||${p.size || ''}`;
        if (!summaryMap[key]) summaryMap[key] = { name: p.name || '', color: p.color || '', size: p.size || '', qty: 0 };
        summaryMap[key].qty += _toN(p.quantity ?? p.qty ?? 0);
      });
    });
    const rows = Object.values(summaryMap);
    const totalProducts = rows.length;
    const totalPieces = rows.reduce((s, r) => s + r.qty, 0);

    let cachedUserName = '';
    try {
      const u = JSON.parse(localStorage.getItem('Dragon_user') || 'null');
      cachedUserName = u && (u.name || u.username) ? (u.name || u.username) : '';
    } catch (e) { }
    const employeeName = userDefaults?.name || userDefaults?.username || cachedUserName || '';
    const noteCode = row.daily_code || '';
    const compName = localStorage.getItem('Dragon_company_name') || '';

    const barcodeSvg = noteCode
      ? `<div class="barcode-wrapper"><svg id="barcode"></svg></div>`
      : '';

    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>إذن تسليم بضاعة</title>` +
      `<style>
        @page { size: 80mm auto; margin: 0; }
        @media print {
          html, body {
            width: 70mm !important;
            max-width: 70mm !important;
            margin: 0 auto !important;
            padding: 2mm 1mm !important;
          }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        html, body { font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; width: 70mm; max-width: 70mm; margin: 0 auto; padding: 2mm 1mm; font-size: 10.5px; color: #000; background: #fff; line-height: 1.3; overflow-x: hidden; }
        .receipt-header { text-align: center; border-bottom: 1.5px dashed #000; padding-bottom: 4px; margin-bottom: 5px; }
        .comp-title { font-size: 12.5px; font-weight: 900; margin-bottom: 2px; }
        .doc-badge { display: inline-block; font-size: 13px; font-weight: 900; border: 1.5px solid #000; padding: 2px 8px; border-radius: 4px; margin: 2px 0; }
        .barcode-wrapper { text-align: center; margin: 3px 0 2px 0; width: 100%; overflow: hidden; display: flex; justify-content: center; }
        .barcode-wrapper svg { max-width: 100% !important; height: 32px !important; display: block; margin: 0 auto; }
        .barcode-code { font-family: monospace; font-size: 11px; font-weight: 900; letter-spacing: 0.5px; text-align: center; margin-top: 1px; }
        .meta-table { width: 100%; margin: 3px 0; font-size: 10px; border-collapse: collapse; }
        .meta-table td { padding: 1.5px 0; vertical-align: top; }
        .meta-lbl { font-weight: bold; color: #222; }
        .meta-val { font-weight: 900; color: #000; }
        .divider { border-bottom: 1px dashed #000; margin: 4px 0; }
        table.items-table { width: 100%; border-collapse: collapse; margin: 5px 0; table-layout: fixed; }
        table.items-table th, table.items-table td { border: 1px solid #000; padding: 3px 2px; font-size: 10px; }
        table.items-table th { background-color: #f0f0f0; font-weight: 900; text-align: center; }
        table.items-table td.col-prod { text-align: right; font-weight: bold; word-break: break-word; overflow-wrap: break-word; width: 42%; padding-right: 2px; }
        table.items-table td.col-color { text-align: center; width: 20%; word-break: break-word; }
        table.items-table td.col-size { text-align: center; width: 18%; word-break: break-word; }
        table.items-table td.col-qty { text-align: center; font-weight: 900; font-size: 11px; width: 20%; background-color: #fafafa; }
        .summary-card { border: 1.5px solid #000; background: #f8f8f8; padding: 4px 5px; margin: 5px 0; border-radius: 4px; }
        .summary-line { display: flex; justify-content: space-between; font-size: 11px; font-weight: 900; padding: 1px 0; }
        .summary-line.grand-total { border-top: 1px dashed #555; margin-top: 2px; padding-top: 2px; font-size: 12px; }
        .signatures { margin-top: 10px; padding-top: 5px; border-top: 1px dashed #000; display: flex; justify-content: space-between; font-size: 9px; font-weight: bold; }
      </style>` +
      `<script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js"></script>` +
      `</head><body>` +
      `<div class="receipt-header">` +
      (compName ? `<div class="comp-title">${compName}</div>` : '') +
      `<div class="doc-badge">إذن تسليم بضاعة</div>` +
      barcodeSvg +
      (noteCode ? `<div class="barcode-code">${noteCode}</div>` : '') +
      `</div>` +
      `<table class="meta-table">` +
      `<tr><td style="width:50%; text-align:right;"><span class="meta-lbl">المندوب: </span><span class="meta-val">${repName || '—'}</span></td>` +
      `<td style="width:50%; text-align:left;"><span class="meta-lbl">الموظف: </span><span class="meta-val">${employeeName || '—'}</span></td></tr>` +
      `<tr><td colspan="2" style="text-align:center; font-size:9.5px; padding-top:2px;"><span class="meta-lbl">التاريخ والوقت: </span><span>${dateStr}</span></td></tr>` +
      `</table>` +
      `<div class="divider"></div>` +
      `<table class="items-table">` +
      `<thead><tr><th style="width:42%;">المنتج</th><th style="width:20%;">اللون</th><th style="width:18%;">المقاس</th><th style="width:20%;">الكمية</th></tr></thead>` +
      `<tbody>` +
      rows.map(r => `<tr><td class="col-prod">${r.name}</td><td class="col-color">${r.color || '—'}</td><td class="col-size">${r.size || '—'}</td><td class="col-qty">${r.qty}</td></tr>`).join('') +
      `</tbody></table>` +
      `<div class="summary-card">` +
      `<div class="summary-line"><span>إجمالي الأصناف:</span><span>${totalProducts} صنف</span></div>` +
      `<div class="summary-line grand-total"><span>إجمالي القطع:</span><span>${totalPieces} قطعة</span></div>` +
      `</div>` +
      `<div class="signatures"><div>توقيع المستلم: .................</div><div>توقيع أمين المخزن: .................</div></div>` +
      (noteCode ? `<script>try{JsBarcode("#barcode","${noteCode}",{format:"CODE128",width:1.3,height:32,displayValue:false,margin:0});}catch(e){}</script>` : '') +
      `</body></html>`;

    const w = window.open('', '_blank', 'width=400,height=800');
    if (!w) { Swal.fire('تنبيه', 'يرجى السماح بفتح النوافذ المنبثقة', 'warning'); return; }
    w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 500);
  };

  const printWaybills = async (row: any) => {
    const journalOrders = _parseJournalOrders(row);
    const allIds = journalOrders.map(x => x.id).filter(Boolean);
    if (allIds.length === 0) {
      Swal.fire('تنبيه', 'لا توجد أوردرات مسجلة لهذه اليومية', 'warning');
      return;
    }
    let fullOrders: any[] = [];
    try { fullOrders = await _fetchOrdersByIds(allIds); } catch (_) { }
    if (fullOrders.length === 0) {
      Swal.fire('تنبيه', 'تعذر تحميل بيانات الأوردرات', 'warning');
      return;
    }
    // Normalise field names so PrintableContent gets what it expects
    const normalised = fullOrders.map(o => ({
      ...o,
      orderNumber: o.orderNumber ?? o.order_number ?? String(o.id ?? ''),
      customerName: o.customerName ?? o.customer_name ?? '',
      phone: o.phone ?? o.phone1 ?? '',
      phone1: o.phone1 ?? o.phone ?? '',
      phone2: o.phone2 ?? '',
    }));
    setWaybillPrintOrders(normalised);
  };

  const printCloseReport = async (row: any) => {
    const repTargetId = row.rep_id || selectedRepId;
    const repName = representatives.find((r: any) => Number(r.id) === Number(repTargetId))?.name || '';
    let dateStr = row.journal_date || row.opened_at || row.created_at || new Date().toISOString();
    const dateOnly = String(dateStr).slice(0, 10);
    const journalId = row.id;
    const isClosedRow = Number(row.is_closed ?? row.closed ?? 0) === 1;

    const currencySymbol = 'ج.م';

    const renderAndPrintHtml = (html: string) => {
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      document.body.appendChild(iframe);

      iframe.contentDocument?.open();
      iframe.contentDocument?.write(html);
      iframe.contentDocument?.close();

      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => { document.body.removeChild(iframe); }, 1000);
        }, 500);
      };
    };

    try {
      // ── 0. إذا كانت هناك لقطة إغلاق محفوظة (close_snapshot_json)، نطبع منها مباشرة دون أي قراءة حية تتأثر باليوميات الجديدة ──
      let snap: any = null;
      if (row.close_snapshot_json) {
        try {
          snap = typeof row.close_snapshot_json === 'string'
            ? JSON.parse(row.close_snapshot_json)
            : row.close_snapshot_json;
        } catch (_) {
          snap = null;
        }
      }

      if (snap && typeof snap === 'object' && snap.version) {
        const sRepName = snap.rep_name || repName;
        const sDate = snap.closed_date || (row.closed_at ? String(row.closed_at).slice(0, 10) : dateOnly);
        const sTime = snap.closed_time || (row.closed_at ? new Date(row.closed_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '');
        const sDailyCode = snap.daily_code || row.daily_code || ('DLY-' + String(row.id).padStart(5, '0'));
        const sEmployee = snap.employee || row.employee || row.closed_by_name || '';
        const sTreasury = snap.treasury_label || 'الخزينة الرئيسية';
        const sAmount = Number(snap.payment_amount ?? row.payment_amount ?? 0);
        const sRepBalBefore = Number(snap.rep_balance_before_close ?? 0);
        const sCurrentDebt = Number(snap.current_debt ?? (sRepBalBefore < 0 ? Math.abs(sRepBalBefore) : 0));
        const sInterimAmt = Number(snap.interim_payment_amount ?? 0);
        const sInterimList: any[] = Array.isArray(snap.interim_payments) ? snap.interim_payments : [];
        const sDelivOrders: any[] = Array.isArray(snap.delivered_orders) ? snap.delivered_orders : [];
        const sRetOrders: any[] = Array.isArray(snap.returned_orders) ? snap.returned_orders : [];
        const sDefOrders: any[] = Array.isArray(snap.deferred_orders) ? snap.deferred_orders : [];
        const sActiveOrders: any[] = Array.isArray(snap.active_orders) ? snap.active_orders : [];

        const sSum = snap.summary || {};
        const sDeliv = sSum.delivered || {};
        const sRet = sSum.returned || {};
        const sDef = sSum.deferred || {};
        const sAct = sSum.active || {};

        const sReturnedVal = Number(sRet.amount ?? sRetOrders.reduce((s, o) => s + Number(o.value || 0), 0));
        const sTotalBeforeReturns = Number(snap.total_required_before_returns ?? (sCurrentDebt + sReturnedVal + sInterimAmt));
        const sNetAfterReturns = Number(snap.net_after_returns ?? Math.max(0, sTotalBeforeReturns - sReturnedVal));
        const sEstimatedRemaining = Number(snap.estimated_remaining ?? row.balance_after_payment ?? row.closing_amount ?? 0);
        const sRepTxType = snap.rep_tx_type || 'none';
        const sRepTxAmount = Number(snap.rep_tx_amount || 0);

        const sDelivHTML = sDelivOrders.map((o: any) => {
          const badgeText = o.is_exchange
            ? '<span style="font-size:10px;color:#7e22ce;font-weight:bold;">(استبدال)</span>'
            : o.is_partial
              ? '<span style="font-size:10px;color:#d97706;">(جزئي)</span>'
              : '';
          return `<tr>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.order_number || o.id} ${badgeText}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customer_name || ''}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${Number(o.pieces || 0)}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(Number(o.value || 0))}</td>
          </tr>`;
        }).join('');

        const sRetHTML = sRetOrders.map((o: any) => {
          const badgeText = o.is_exchange
            ? '<span style="font-size:10px;color:#7e22ce;font-weight:bold;">(استبدال)</span>'
            : o.is_partial
              ? '<span style="font-size:10px;color:#d97706;">(جزئي)</span>'
              : '';
          return `<tr>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.order_number || o.id} ${badgeText}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customer_name || ''}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${Number(o.pieces || 0)}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(Number(o.value || 0))}</td>
          </tr>`;
        }).join('');

        const sDefHTML = sDefOrders.map((o: any) => `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.order_number || o.id}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customer_name || ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${Number(o.pieces || 0)}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(Number(o.value || 0))}</td>
        </tr>`).join('');

        const sActHTML = sActiveOrders.map((o: any) => {
          const st = String(o.status || '').toLowerCase();
          const stBadge = st === 'returned_with_rep'
            ? '<span style="font-size:10px;color:#ea580c;">(مرتجع مع المندوب)</span>'
            : st === 'partial_return'
              ? '<span style="font-size:10px;color:#dc2626;">(مرتجع جزئي)</span>'
              : '';
          return `<tr>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.order_number || o.id} ${stBadge}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customer_name || ''}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${Number(o.pieces || 0)}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(Number(o.value || 0))}</td>
          </tr>`;
        }).join('');

        const sInterimHTML = sInterimList.map((p: any, idx: number) => {
          const trName = p.treasury_name || treasuries.find((t: any) => String(t.id) === String(p.treasury_id))?.name || 'خزينة';
          const dateDisplay = (p.date && p.time) ? `${p.date} ${p.time}` : (p.created_at || p.datetime || p.date || p.time || '—');
          return `<tr>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;">${idx + 1}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;white-space:nowrap;" dir="ltr">${dateDisplay}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${trName}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:center;font-weight:bold;color:#059669;">${money(Number(p.amount || 0))} ${currencySymbol}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${p.notes || '—'}</td>
            <td style="padding:4px;border:1px solid #ccc;text-align:right;">${p.employee || '—'}</td>
          </tr>`;
        }).join('');

        const snapHtml = `
        <html dir="rtl" lang="ar">
        <head>
          <title>تقرير إغلاق يومية مندوب - ${sRepName}</title>
          <style>
            body { font-family: Tahoma, Arial, sans-serif; font-size: 12px; margin: 16px; line-height: 1.5; direction: rtl; color: #111; }
            .header { text-align: center; margin-bottom: 14px; border-bottom: 2px solid #000; padding-bottom: 8px; }
            h2 { margin: 0 0 4px; font-size: 16px; }
            h4 { margin: 12px 0 4px; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
            th { background: #eee; padding: 4px 6px; border: 1px solid #ccc; text-align: right; font-weight: bold; }
            td { padding: 4px 6px; border: 1px solid #ccc; }
            .summary-top { border: 1px solid #bbb; border-radius: 6px; padding: 8px 12px; background: #fafafa; margin-bottom: 10px; font-size: 12px; }
            .summary-top .title { font-weight: bold; font-size: 13px; margin-bottom: 6px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
            .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px; }
            .box { border: 1px solid #bbb; border-radius: 6px; padding: 8px 10px; background: #fff; }
            .box .box-title { font-weight: bold; font-size: 11px; border-bottom: 1px solid #ddd; padding-bottom: 4px; margin-bottom: 5px; color: #333; }
            .box .row { display: flex; justify-content: space-between; font-size: 11px; padding: 1px 0; }
            .box .row .val { font-weight: bold; direction: ltr; }
            @media print { body { margin: 8px; font-size: 11px; } .no-print { display: none; } }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>تقرير إغلاق يومية المندوب: ${sRepName}</h2>
            <div style="font-size:11px;">تاريخ الإغلاق: <span dir="ltr">${sDate}${sTime ? ' ' + sTime : ''}</span> | رقم اليومية: ${sDailyCode}</div>
            ${sEmployee ? `<div style="font-size:11px;margin-top:2px;">الموظف المسؤول: <b>${sEmployee}</b></div>` : ''}
          </div>

          <div class="summary-top" style="background: #ffffff; border: 2px solid #059669; padding: 12px 14px; margin-bottom: 12px;">
            <div class="title" style="color: #065f46; border-bottom: 1.5px solid #a7f3d0; font-size: 13px; margin-bottom: 8px; padding-bottom: 4px;">
              💰 بيان تصفية الحساب المالي لليومية (خطوة بخطوة)
            </div>
            <table style="width: 100%; border: none; margin-bottom: 0; font-size: 12px;">
              <tr style="background: #f8fafc; font-weight: bold; border-bottom: 1px solid #cbd5e1;">
                <td style="padding: 6px; border: none; text-align: right;">1. إجمالي المبلغ المطلوب قبل خصم المرتجعات:</td>
                <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-size: 13px;"><b>${money(sTotalBeforeReturns)} ${currencySymbol}</b></td>
              </tr>
              <tr style="color: #dc2626; border-bottom: 1px dashed #e2e8f0;">
                <td style="padding: 6px; border: none; text-align: right;">(-) يُخصم: إجمالي قيمة المرتجع (${sRetOrders.length} طلب مرتجع كلي وجزئي):</td>
                <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">- ${money(sReturnedVal)} ${currencySymbol}</td>
              </tr>
              <tr style="background: #fffbeb; font-weight: bold; border-bottom: 1px solid #fef3c7;">
                <td style="padding: 5px 6px; border: none; text-align: right; color: #92400e;">= الصافي المطلوب بعد استبعاد المرتجع:</td>
                <td style="padding: 5px 6px; border: none; text-align: left; direction: ltr; color: #92400e;">${money(sNetAfterReturns)} ${currencySymbol}</td>
              </tr>
              <tr style="color: #059669; border-bottom: 1px dashed #e2e8f0;">
                <td style="padding: 6px; border: none; text-align: right;">(-) يُخصم: إجمالي الدفعات المسددة تحت الحساب أثناء اليومية (${sInterimList.length} دفعة):</td>
                <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">- ${money(sInterimAmt)} ${currencySymbol}</td>
              </tr>
              <tr style="background: #f0fdf4; font-weight: bold; border-bottom: 1px solid #bbf7d0;">
                <td style="padding: 6px; border: none; text-align: right; color: #166534;">= المبلغ المطلوب تسويته للتقفيل النهائي:</td>
                <td style="padding: 6px; border: none; text-align: left; direction: ltr; color: #166534; font-size: 13px;">${money(sCurrentDebt)} ${currencySymbol} ${sRepBalBefore !== 0 ? `(${balanceLabel(sRepBalBefore)})` : ''}</td>
              </tr>
              <tr style="color: #2563eb; border-bottom: 2px solid #059669;">
                <td style="padding: 6px; border: none; text-align: right;">(-) يُخصم: المبلغ المدفوع للتقفيل النهائي الآن (${sTreasury}):</td>
                <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">- ${money(sAmount)} ${currencySymbol}</td>
              </tr>
              <tr style="background: #fdf2f8; font-weight: bold;">
                <td style="padding: 8px 6px; border: none; text-align: right; font-size: 13px; color: #9d174d;">(=) الرصيد المتبقي على / للمندوب بعد الإغلاق:</td>
                <td style="padding: 8px 6px; border: none; text-align: left; direction: ltr; font-size: 15px; color: #be185d;">
                  <b>${money(Math.abs(sEstimatedRemaining))} ${currencySymbol}</b> <span style="font-size: 11px;">(${Math.abs(sEstimatedRemaining) === 0 ? 'خالص' : balanceLabel(sEstimatedRemaining)})</span>
                </td>
              </tr>
            </table>
            ${(sInterimAmt > 0 || sAmount > 0) ? `
            <div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #d1fae5; font-size: 11px; display: flex; justify-content: space-between; color: #047857;">
              <span>💡 <b>إجمالي المبالغ المحصلة فعلياً لليومية (تحت الحساب + التقفيل):</b></span>
              <b dir="ltr">${money(sInterimAmt + sAmount)} ${currencySymbol}</b>
            </div>` : ''}
            ${sRepTxType !== 'none' && sRepTxAmount > 0 ? `
            <div style="margin-top: 4px; font-size: 11px; display: flex; justify-content: space-between; color: #64748b;">
              <span>${sRepTxType === 'bonus' ? 'حافز إضافي' : 'غرامة'}:</span>
              <b dir="ltr">${money(sRepTxAmount)} ${currencySymbol}</b>
            </div>` : ''}
          </div>

          ${sInterimList.length > 0 ? `
          <h4>💵 تفاصيل الدفعات المسددة تحت الحساب أثناء اليومية (${sInterimList.length} دفعة — إجمالي: ${money(sInterimAmt)} ${currencySymbol})</h4>
          <table>
            <tr>
              <th style="width:5%;text-align:center;">#</th>
              <th style="width:20%;text-align:center;">التاريخ والوقت</th>
              <th style="width:20%;text-align:right;">الخزينة</th>
              <th style="width:15%;text-align:center;">المبلغ</th>
              <th style="width:25%;text-align:right;">ملاحظات</th>
              <th style="width:15%;text-align:right;">الموظف</th>
            </tr>
            ${sInterimHTML}
          </table>` : ''}

          <div class="grid3">
            <div class="box">
              <div class="box-title">✅ التسليم الكامل</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sDeliv.full_count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sDeliv.full_pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sDeliv.full_amount || 0))} ${currencySymbol}</span></div>
            </div>
            <div class="box">
              <div class="box-title">🔀 التسليم الجزئي</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sDeliv.partial_count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sDeliv.partial_pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sDeliv.partial_amount || 0))} ${currencySymbol}</span></div>
            </div>
            <div class="box">
              <div class="box-title">🔄 الارجاع الكلي</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sRet.full_count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sRet.full_pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sRet.full_amount || 0))} ${currencySymbol}</span></div>
            </div>
            <div class="box">
              <div class="box-title">↩️ الارجاع الجزئي</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sRet.partial_count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sRet.partial_pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sRet.partial_amount || 0))} ${currencySymbol}</span></div>
            </div>
            <div class="box">
              <div class="box-title">⬇️ النزول (المؤجل)</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sDef.count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sDef.pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sDef.amount || 0))} ${currencySymbol}</span></div>
            </div>
            <div class="box" style="border-color:#3b82f6;background:#eff6ff;">
              <div class="box-title" style="color:#1d4ed8;">📦 متبقي في العهدة الحالية</div>
              <div class="row"><span>عدد الطلبات</span><span class="val">${Number(sAct.count || 0)} طلب</span></div>
              <div class="row"><span>إجمالى القطع</span><span class="val">${Number(sAct.pieces || 0)}</span></div>
              <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(Number(sAct.amount || 0))} ${currencySymbol}</span></div>
            </div>
          </div>

          ${sDelivOrders.length > 0 ? `
          <h4>تفاصيل طلبات التسليم (${sDelivOrders.length} طلب) — القطع: ${Number(sDeliv.pieces || 0)} — إجمالي: ${money(Number(sDeliv.amount || 0))} ${currencySymbol}</h4>
          <table><tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>${sDelivHTML}</table>` : ''}

          ${sRetOrders.length > 0 ? `
          <h4>تفاصيل طلبات المرتجع (${sRetOrders.length} طلب) — القطع: ${Number(sRet.pieces || 0)} — إجمالي: ${money(sReturnedVal)} ${currencySymbol}</h4>
          <table><tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>${sRetHTML}</table>` : ''}

          ${sDefOrders.length > 0 ? `
          <h4>تفاصيل طلبات النزول (المؤجل) (${sDefOrders.length} طلب) — القطع: ${Number(sDef.pieces || 0)} — إجمالي: ${money(Number(sDef.amount || 0))} ${currencySymbol}</h4>
          <table><tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>${sDefHTML}</table>` : ''}

          ${sActiveOrders.length > 0 ? `
          <h4>تفاصيل طلبات العهدة الحالية المتبقية مع المندوب (${sActiveOrders.length} طلب) — القطع: ${Number(sAct.pieces || 0)} — إجمالي: ${money(Number(sAct.amount || 0))} ${currencySymbol}</h4>
          <table><tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>${sActHTML}</table>` : ''}
        </body>
        </html>`;

        renderAndPrintHtml(snapHtml);
        return;
      }

      // 1. جلب الأوردرات المرتبطة بهذه اليومية (لليوميات القديمة التي أُغلقت قبل حفظ اللقطة)
      const ordersRes = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getJournalOrders&rep_id=${encodeURIComponent(repTargetId)}&journal_ids=${journalId}`).then(r => r.json()).catch(() => null);

      let rawDelivered: any[] = [];
      let rawReturned: any[] = [];
      let deferredList: any[] = [];

      if (ordersRes && ordersRes.success) {
        rawDelivered = ordersRes.delivered || [];
        rawReturned = ordersRes.returned || [];
        const rawDeferred = ordersRes.deferred || [];
        deferredList = rawDeferred.filter((o: any) => String(o.journal_id || o.journalId) === String(journalId));
      } else {
        const journalOrdersMeta = _parseJournalOrders(row);
        const allIds = journalOrdersMeta.map((x: any) => x.id).filter(Boolean);
        if (allIds.length > 0) {
          const allOrders = await _fetchOrdersByIds(allIds);
          rawDelivered = allOrders.filter(o => computeDeliveredNetPieces(o) > 0);
          rawReturned = allOrders.filter(o => computeReturnedPieces(o) > 0);
          deferredList = allOrders.filter((o: any) => {
            const st = String(o.status || '').toLowerCase();
            return st === 'deferred' || st === 'deferred_order' || st === 'deferred_orders' || st === 'with_rep' || st === 'postponed';
          });
        }
      }

      // جلب العهدة النشطة المتبقية مع المندوب (لليومية المفتوحة فقط؛ اليومية المغلقة لا تسحب عهدة اليوميات الجديدة!)
      let rawActive: any[] = [];
      if (!isClosedRow) {
        try {
          const custodyRes = await fetch(`${API_BASE_PATH}/api.php?module=sales&action=getSalesActiveWithRep&rep_id=${encodeURIComponent(repTargetId)}`).then(r => r.json()).catch(() => null);
          if (custodyRes && custodyRes.success && Array.isArray(custodyRes.data)) {
            rawActive = custodyRes.data;
          }
        } catch (e) {}
      }

      // 2. معالجة الدفعات تحت الحساب (interim payments)
      let interimPaymentsList: any[] = [];
      let interimPaymentAmount = Number(row.interim_payment_amount || 0);

      if (row.interim_payments_json) {
        try {
          const parsed = typeof row.interim_payments_json === 'string' ? JSON.parse(row.interim_payments_json) : row.interim_payments_json;
          if (Array.isArray(parsed) && parsed.length > 0) {
            interimPaymentsList = parsed;
          }
        } catch (e) {}
      }

      if (interimPaymentsList.length === 0) {
        try {
          const txRes = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=getByRelated&related_to_type=rep&related_to_id=${encodeURIComponent(repTargetId)}`).then(r => r.json()).catch(() => null);
          if (txRes && txRes.success && Array.isArray(txRes.data)) {
            const matchedTxs = txRes.data.filter((t: any) => {
              const dt = typeof t.details === 'string' ? JSON.parse(t.details || '{}') : (t.details || {});
              return dt.action === 'interimDailyPayment' && String(dt.journal_id) === String(journalId);
            });
            if (matchedTxs.length > 0) {
              interimPaymentsList = matchedTxs.map((t: any) => {
                const dt = typeof t.details === 'string' ? JSON.parse(t.details || '{}') : (t.details || {});
                return {
                  payment_id: t.id,
                  amount: Number(t.amount || 0),
                  treasury_id: t.treasury_id,
                  treasury_name: dt.treasury_name || 'خزينة',
                  date: t.transaction_date ? String(t.transaction_date).slice(0, 10) : '',
                  time: t.transaction_date ? new Date(t.transaction_date).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '',
                  notes: dt.notes || '',
                  employee: dt.created_by_name || ''
                };
              });
              if (interimPaymentAmount === 0) {
                interimPaymentAmount = interimPaymentsList.reduce((s: number, p: any) => s + Number(p.amount || 0), 0);
              }
            }
          }
        } catch (e) {}
      }

      // 3. تحديد الخزينة وتفاصيل الإغلاق
      let pTreasury = 'مدفوعات إليكترونية';
      if (row.payment_action === 'electronic' || row.payment_type === 'electronic') {
        pTreasury = 'مدفوعات إليكترونية';
      } else if (row.treasury_name) {
        pTreasury = row.treasury_name;
      } else if (row.treasury_id) {
        const foundTr = treasuries.find((t: any) => Number(t.id) === Number(row.treasury_id));
        pTreasury = foundTr ? foundTr.name : `خزينة #${row.treasury_id}`;
      } else if (userDefaults?.default_treasury_id) {
        const defTr = treasuries.find((t: any) => Number(t.id) === Number(userDefaults.default_treasury_id));
        pTreasury = defTr ? defTr.name : 'الخزينة الرئيسية';
      } else {
        pTreasury = 'الخزينة الرئيسية';
      }

      const pRepName = repName;
      const pDate = row.closed_at ? String(row.closed_at).slice(0, 10) : dateOnly;
      const pTime = row.closed_at ? new Date(row.closed_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '';
      const pDailyCode = row.daily_code || ('DLY-' + String(row.id).padStart(5, '0'));
      const pEmployee = row.employee || row.closed_by_name || userDefaults?.name || userDefaults?.username || '';

      // 4. دمج وتصفية القوائم تماماً مثل SalesDailyClose
      const _uniqOrdersById = (arr: any[]) => {
        const seen = new Set<string>();
        const out: any[] = [];
        for (const it of (arr || [])) {
          const id = String(it?.order_id ?? it?.id ?? '');
          if (!id || seen.has(id)) continue;
          seen.add(id);
          out.push(it);
        }
        return out;
      };

      const deferredIds = new Set(deferredList.map((o: any) => String(o?.order_id ?? o?.id ?? '')));

      const finalDeliveredList = _uniqOrdersById([
        ...rawDelivered,
        ...rawReturned.filter((o: any) => computeDeliveredNetPieces(o) > 0)
      ]).filter((o: any) => {
        const id = String(o?.order_id ?? o?.id ?? '');
        return !deferredIds.has(id) && computeDeliveredNetPieces(o) > 0;
      });

      const finalReturnedList = _uniqOrdersById([
        ...rawReturned,
        ...rawDelivered.filter((o: any) => computeReturnedPieces(o) > 0)
      ]).filter((o: any) => {
        const id = String(o?.order_id ?? o?.id ?? '');
        return !deferredIds.has(id);
      });

      const deferredOrders = _uniqOrdersById(deferredList);

      const activeOrders = _uniqOrdersById(rawActive).filter((o: any) => {
        const id = String(o?.order_id ?? o?.id ?? '');
        return !deferredIds.has(id) && !finalDeliveredList.some((d: any) => String(d?.order_id ?? d?.id ?? '') === id);
      });

      // 5. الإحصائيات والتجميعات
      const sum = (arr: any[], fn: (o: any) => number) => arr.reduce((s, x) => s + fn(x), 0);

      const delivFullList = finalDeliveredList.filter((o: any) => computeDeliveredNetPieces(o) > 0 && computeReturnedPieces(o) === 0);
      const delivPartialList = finalDeliveredList.filter((o: any) => computeDeliveredNetPieces(o) > 0 && computeReturnedPieces(o) > 0);

      const returnFullList = finalReturnedList.filter((o: any) => computeReturnedPieces(o) > 0 && !isOrderPartialReturnInReturnedList(o));
      const returnPartialList = finalReturnedList.filter((o: any) => computeReturnedPieces(o) > 0 && isOrderPartialReturnInReturnedList(o));

      const delivFullCount = delivFullList.length;
      const delivFullPieces = sum(delivFullList, computeDeliveredNetPieces);
      const delivFullAmount = sum(delivFullList, computeDeliveredNetValue);

      const delivPartialCount = delivPartialList.length;
      const delivPartialPieces = sum(delivPartialList, computeDeliveredNetPieces);
      const delivPartialAmount = sum(delivPartialList, computeDeliveredNetValue);

      const returnFullCount = returnFullList.length;
      const returnFullPieces = sum(returnFullList, computeReturnedPieces);
      const returnFullAmount = sum(returnFullList, computeReturnedOrderValue);

      const returnPartialCount = returnPartialList.length;
      const returnPartialPieces = sum(returnPartialList, computeReturnedPieces);
      const returnPartialAmount = sum(returnPartialList, computeReturnedOrderValue);

      const deferredCount = deferredOrders.length;
      const deferredPiecesSum = sum(deferredOrders, computePieces);
      const deferredAmountSum = sum(deferredOrders, computeOrderValueWithoutShipping);

      const activeCount = activeOrders.length;
      const activePiecesSum = activeOrders.reduce((s: number, o: any) => s + computePieces(o), 0);
      const activeAmountSum = activeOrders.reduce((s: number, o: any) => s + computeActiveOrderDisplayValue(o), 0);

      const deliveredPieces = sum(finalDeliveredList, computeDeliveredNetPieces);
      const deliveredValue = sum(finalDeliveredList, computeDeliveredNetValue);
      const returnedPieces = sum(finalReturnedList, computeReturnedPieces);
      const returnedValue = sum(finalReturnedList, computeReturnedOrderValue);
      const deferredPieces = deferredPiecesSum;
      const deferredValue = deferredAmountSum;

      // 6. الحسابات المالية الدقيقة (fallback لليوميات القديمة بدون لقطة)
      const pAmount = Number(row.payment_amount ?? 0);
      const pAct = String(row.payment_action || '').toLowerCase();
      const hasAfterPayVal = row.balance_after_payment !== null && row.balance_after_payment !== undefined && row.balance_after_payment !== '';
      const hasClosingVal = row.closing_amount !== null && row.closing_amount !== undefined && row.closing_amount !== '';
      let balanceAfterPayment = hasAfterPayVal
        ? Number(row.balance_after_payment)
        : (hasClosingVal ? Number(row.closing_amount) : Number(row.prev_balance ?? 0));
      let prevBalance = Number(row.prev_balance ?? 0);
      if (isClosedRow && (hasAfterPayVal || hasClosingVal)) {
        if (pAct === 'collect') prevBalance = balanceAfterPayment - pAmount;
        else if (pAct === 'pay') prevBalance = balanceAfterPayment + pAmount;
        else prevBalance = balanceAfterPayment;
      } else if (pAmount === 0 && (!row.balance_after_payment || Number(row.balance_after_payment) === 0) && prevBalance !== 0) {
        balanceAfterPayment = prevBalance;
      }

      const currentDebt = prevBalance < 0 ? Math.abs(prevBalance) : 0;
      const totalRequiredBeforeReturns = currentDebt + returnedValue + interimPaymentAmount;
      const netAfterReturns = Math.max(0, totalRequiredBeforeReturns - returnedValue);
      const estimatedRemaining = balanceAfterPayment;

      // 7. إنشاء صفوف الجداول
      const delivHTML = finalDeliveredList.map((o: any) => {
        const isPartial = computeReturnedPieces(o) > 0 && computeDeliveredNetPieces(o) > 0;
        return `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.orderNumber || o.order_number || o.id} ${isPartial ? '<span style="font-size:10px;color:#d97706;">(جزئي)</span>' : ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customerName || o.customer_name || o.name || ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${computeDeliveredNetPieces(o)}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(computeDeliveredNetValue(o))}</td>
        </tr>`;
      }).join('');

      const retHTML = finalReturnedList.map((o: any) => {
        const isPartial = isOrderPartialReturnInReturnedList(o);
        return `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.orderNumber || o.order_number || o.id} ${isPartial ? '<span style="font-size:10px;color:#d97706;">(جزئي)</span>' : ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customerName || o.customer_name || o.name || ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${computeReturnedPieces(o)}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(computeReturnedOrderValue(o))}</td>
        </tr>`;
      }).join('');

      const defHTML = deferredOrders.map((o: any) => {
        return `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.orderNumber || o.order_number || o.id}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customerName || o.customer_name || o.name || ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${computePieces(o)}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(computeOrderValueWithoutShipping(o))}</td>
        </tr>`;
      }).join('');

      const activeHTML = activeOrders.map((o: any) => {
        const isRetWithRep = String(o.status || o.order_status || o.journal_status || '').toLowerCase() === 'returned_with_rep';
        const isPart = String(o.status || o.order_status || o.journal_status || '').toLowerCase() === 'partial_return';
        return `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">#${o.orderNumber || o.order_number || o.id} ${isRetWithRep ? '<span style="font-size:10px;color:#ea580c;">(مرتجع مع المندوب)</span>' : isPart ? '<span style="font-size:10px;color:#dc2626;">(مرتجع جزئي)</span>' : ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${o.customerName || o.customer_name || o.name || ''}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${computePieces(o)}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${money(computeActiveOrderDisplayValue(o))}</td>
        </tr>`;
      }).join('');

      const interimHTML = interimPaymentsList.map((p: any, idx: number) => {
        const trName = treasuries.find((t: any) => String(t.id) === String(p.treasury_id))?.name || p.treasury_name || 'خزينة';
        let dateDisplay = '';
        if (p.date && p.time) {
          dateDisplay = `${p.date} ${p.time}`;
        } else if (p.created_at) {
          dateDisplay = String(p.created_at);
        } else if (p.datetime) {
          dateDisplay = String(p.datetime);
        } else if (p.date) {
          dateDisplay = String(p.date);
        } else if (p.time) {
          dateDisplay = String(p.time);
        } else {
          dateDisplay = '—';
        }

        return `<tr>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;">${idx + 1}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;white-space:nowrap;" dir="ltr">${dateDisplay}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${trName}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:center;font-weight:bold;color:#059669;">${money(p.amount)} ${currencySymbol}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${p.notes || '—'}</td>
          <td style="padding:4px;border:1px solid #ccc;text-align:right;">${p.employee || '—'}</td>
        </tr>`;
      }).join('');

      const html = `
      <html dir="rtl" lang="ar">
      <head>
        <title>تقرير إغلاق يومية مندوب - ${pRepName}</title>
        <style>
          body { font-family: Tahoma, Arial, sans-serif; font-size: 12px; margin: 16px; line-height: 1.5; direction: rtl; color: #111; }
          .header { text-align: center; margin-bottom: 14px; border-bottom: 2px solid #000; padding-bottom: 8px; }
          h2 { margin: 0 0 4px; font-size: 16px; }
          h4 { margin: 12px 0 4px; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 11px; }
          th { background: #eee; padding: 4px 6px; border: 1px solid #ccc; text-align: right; font-weight: bold; }
          td { padding: 4px 6px; border: 1px solid #ccc; }
          .summary-top { border: 1px solid #bbb; border-radius: 6px; padding: 8px 12px; background: #fafafa; margin-bottom: 10px; font-size: 12px; }
          .summary-top .title { font-weight: bold; font-size: 13px; margin-bottom: 6px; border-bottom: 1px solid #ddd; padding-bottom: 4px; }
          .summary-top .row { display: flex; justify-content: space-between; padding: 2px 0; }
          .summary-top .row b { direction: ltr; }
          .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
          .grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin-bottom: 10px; }
          .box { border: 1px solid #bbb; border-radius: 6px; padding: 8px 10px; background: #fff; }
          .box .box-title { font-weight: bold; font-size: 11px; border-bottom: 1px solid #ddd; padding-bottom: 4px; margin-bottom: 5px; color: #333; }
          .box .row { display: flex; justify-content: space-between; font-size: 11px; padding: 1px 0; }
          .box .row .val { font-weight: bold; direction: ltr; }
          .remaining-box { border: 2px solid #000; border-radius: 6px; padding: 10px; background: #f0fdf4; text-align: center; margin-bottom: 10px; }
          .remaining-box .label { font-size: 12px; color: #555; margin-bottom: 4px; }
          .remaining-box .amount { font-size: 20px; font-weight: bold; direction: ltr; color: #065f46; }
          .account-box { border: 1px solid #bbb; border-radius: 6px; padding: 8px 12px; background: #fffbea; margin-bottom: 10px; font-size: 12px; }
          .account-box .title { font-weight: bold; margin-bottom: 5px; }
          .account-box .row { display: flex; justify-content: space-between; padding: 2px 0; }
          @media print {
            body { margin: 8px; font-size: 11px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>تقرير إغلاق يومية المندوب: ${pRepName}</h2>
          <div style="font-size:11px;">تاريخ الإغلاق: <span dir="ltr">${pDate}${pTime ? ' ' + pTime : ''}</span> | رقم اليومية: ${pDailyCode}</div>
          ${pEmployee ? `<div style="font-size:11px;margin-top:2px;">الموظف المسؤول: <b>${pEmployee}</b></div>` : ''}
        </div>

        <!-- بيان تصفية الحساب المالي لليومية بتسلسل الخصومات الدقيق -->
        <div class="summary-top" style="background: #ffffff; border: 2px solid #059669; padding: 12px 14px; margin-bottom: 12px;">
          <div class="title" style="color: #065f46; border-bottom: 1.5px solid #a7f3d0; font-size: 13px; margin-bottom: 8px; padding-bottom: 4px;">
            💰 بيان تصفية الحساب المالي لليومية (خطوة بخطوة)
          </div>
          
          <table style="width: 100%; border: none; margin-bottom: 0; font-size: 12px;">
            <tr style="background: #f8fafc; font-weight: bold; border-bottom: 1px solid #cbd5e1;">
              <td style="padding: 6px; border: none; text-align: right;">1. إجمالي المبلغ المطلوب قبل خصم المرتجعات:</td>
              <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-size: 13px;"><b>${money(totalRequiredBeforeReturns)} ${currencySymbol}</b></td>
            </tr>

            <tr style="color: #dc2626; border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 6px; border: none; text-align: right;">
                (-) يُخصم: إجمالي قيمة المرتجع (${finalReturnedList.length} طلب مرتجع كلي وجزئي):
              </td>
              <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">
                - ${money(returnedValue)} ${currencySymbol}
              </td>
            </tr>

            <tr style="background: #fffbeb; font-weight: bold; border-bottom: 1px solid #fef3c7;">
              <td style="padding: 5px 6px; border: none; text-align: right; color: #92400e;">
                = الصافي المطلوب بعد استبعاد المرتجع:
              </td>
              <td style="padding: 5px 6px; border: none; text-align: left; direction: ltr; color: #92400e;">
                ${money(netAfterReturns)} ${currencySymbol}
              </td>
            </tr>

            <tr style="color: #059669; border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 6px; border: none; text-align: right;">
                (-) يُخصم: إجمالي الدفعات المسددة تحت الحساب أثناء اليومية (${interimPaymentsList.length} دفعة):
              </td>
              <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">
                - ${money(interimPaymentAmount)} ${currencySymbol}
              </td>
            </tr>

            <tr style="background: #f0fdf4; font-weight: bold; border-bottom: 1px solid #bbf7d0;">
              <td style="padding: 6px; border: none; text-align: right; color: #166534;">
                = المبلغ المطلوب تسويته للتقفيل النهائي:
              </td>
              <td style="padding: 6px; border: none; text-align: left; direction: ltr; color: #166534; font-size: 13px;">
                ${money(currentDebt)} ${currencySymbol} ${prevBalance !== 0 ? `(${balanceLabel(prevBalance)})` : ''}
              </td>
            </tr>

            <tr style="color: #2563eb; border-bottom: 2px solid #059669;">
              <td style="padding: 6px; border: none; text-align: right;">
                (-) يُخصم: المبلغ المدفوع للتقفيل النهائي الآن (${pTreasury}):
              </td>
              <td style="padding: 6px; border: none; text-align: left; direction: ltr; font-weight: bold;">
                - ${money(pAmount)} ${currencySymbol}
              </td>
            </tr>

            <tr style="background: #fdf2f8; font-weight: bold;">
              <td style="padding: 8px 6px; border: none; text-align: right; font-size: 13px; color: #9d174d;">
                (=) الرصيد المتبقي على / للمندوب بعد الإغلاق:
              </td>
              <td style="padding: 8px 6px; border: none; text-align: left; direction: ltr; font-size: 15px; color: #be185d;">
                <b>${money(Math.abs(estimatedRemaining))} ${currencySymbol}</b> <span style="font-size: 11px;">(${Math.abs(estimatedRemaining) === 0 ? 'خالص' : balanceLabel(estimatedRemaining)})</span>
              </td>
            </tr>
          </table>

          ${(interimPaymentAmount > 0 || pAmount > 0) ? `
          <div style="margin-top: 8px; padding-top: 6px; border-top: 1px solid #d1fae5; font-size: 11px; display: flex; justify-content: space-between; color: #047857;">
            <span>💡 <b>إجمالي المبالغ المحصلة فعلياً لليومية (تحت الحساب + التقفيل):</b></span>
            <b dir="ltr">${money(interimPaymentAmount + pAmount)} ${currencySymbol}</b>
          </div>
          ` : ''}
        </div>

        ${interimPaymentsList.length > 0 ? `
        <!-- جدول الدفعات المسددة تحت الحساب -->
        <h4>💵 تفاصيل الدفعات المسددة تحت الحساب أثناء اليومية (${interimPaymentsList.length} دفعة — إجمالي: ${money(interimPaymentAmount)} ${currencySymbol})</h4>
        <table>
          <tr>
            <th style="width:5%;text-align:center;">#</th>
            <th style="width:20%;text-align:center;">التاريخ والوقت</th>
            <th style="width:20%;text-align:right;">الخزينة</th>
            <th style="width:15%;text-align:center;">المبلغ</th>
            <th style="width:25%;text-align:right;">ملاحظات</th>
            <th style="width:15%;text-align:right;">الموظف</th>
          </tr>
          ${interimHTML}
        </table>
        ` : ''}

        <!-- صناديق الإحصاء الشاملة -->
        <div class="grid3">
          <div class="box">
            <div class="box-title">✅ التسليم الكامل</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${delivFullCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${delivFullPieces}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(delivFullAmount)} ${currencySymbol}</span></div>
          </div>
          <div class="box">
            <div class="box-title">🔀 التسليم الجزئي</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${delivPartialCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${delivPartialPieces}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(delivPartialAmount)} ${currencySymbol}</span></div>
          </div>
          <div class="box">
            <div class="box-title">🔄 الارجاع الكلي</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${returnFullCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${returnFullPieces}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(returnFullAmount)} ${currencySymbol}</span></div>
          </div>
          <div class="box">
            <div class="box-title">↩️ الارجاع الجزئي</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${returnPartialCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${returnPartialPieces}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(returnPartialAmount)} ${currencySymbol}</span></div>
          </div>
          <div class="box">
            <div class="box-title">⬇️ النزول (المؤجل)</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${deferredCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${deferredPiecesSum}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(deferredAmountSum)} ${currencySymbol}</span></div>
          </div>
          <div class="box" style="border-color:#3b82f6;background:#eff6ff;">
            <div class="box-title" style="color:#1d4ed8;">📦 متبقي في العهدة الحالية</div>
            <div class="row"><span>عدد الطلبات</span><span class="val">${activeCount} طلب</span></div>
            <div class="row"><span>إجمالى القطع</span><span class="val">${activePiecesSum}</span></div>
            <div class="row"><span>إجمالى المبلغ</span><span class="val">${money(activeAmountSum)} ${currencySymbol}</span></div>
          </div>
        </div>

        ${finalDeliveredList.length > 0 ? `
        <h4>تفاصيل طلبات التسليم (${finalDeliveredList.length} طلب) — القطع: ${deliveredPieces} — إجمالي: ${money(deliveredValue)} ${currencySymbol}</h4>
        <table>
          <tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>
          ${delivHTML}
        </table>
        ` : ''}

        ${finalReturnedList.length > 0 ? `
        <h4>تفاصيل طلبات المرتجع (${finalReturnedList.length} طلب) — القطع: ${returnedPieces} — إجمالي: ${money(returnedValue)} ${currencySymbol}</h4>
        <table>
          <tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>
          ${retHTML}
        </table>
        ` : ''}

        ${deferredOrders.length > 0 ? `
        <h4>تفاصيل طلبات النزول (المؤجل) (${deferredOrders.length} طلب) — القطع: ${deferredPieces} — إجمالي: ${money(deferredValue)} ${currencySymbol}</h4>
        <table>
          <tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>
          ${defHTML}
        </table>
        ` : ''}

        ${activeOrders.length > 0 ? `
        <h4>تفاصيل طلبات العهدة الحالية المتبقية مع المندوب (${activeOrders.length} طلب) — القطع: ${activePiecesSum} — إجمالي: ${money(activeAmountSum)} ${currencySymbol}</h4>
        <table>
          <tr><th>رقم الأوردر</th><th>العميل</th><th style="text-align:center;">القطع</th><th style="text-align:center;">القيمة</th></tr>
          ${activeHTML}
        </table>
        ` : ''}

      </body>
      </html>
    `;

      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      document.body.appendChild(iframe);

      // Firefox fallback
      iframe.contentDocument?.open();
      iframe.contentDocument?.write(html);
      iframe.contentDocument?.close();

      iframe.onload = () => {
        setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => { document.body.removeChild(iframe); }, 1000);
        }, 500);
      };
    } catch (e) {
      console.error('Print close report error', e);
      Swal.fire('خطأ', 'فشل تحميل أو طباعة التقرير', 'error');
    }
  };

  const fetchRepTransactions = async () => {
    try {
      const r = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=getByRelated&related_to_type=rep&related_to_id=${selectedRepId}`);
      const jr = await r.json();
      if (jr.success) {
        const txs = (jr.data || []).map((t: any) => ({
          ...t,
          _label: (t.title && String(t.title).trim()) ? t.title : ((t.memo && String(t.memo).trim()) ? t.memo : getTxLabelEnhanced(t.type || t.tx_type || '', parseTxDetails(t.details || t.data || {})))
        }));
        setRepTransactions(txs);
      }
    } catch (e) { console.error('Failed to fetch rep transactions', e); }
  };

  const handleCreateTransaction = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedRepId) return Swal.fire('اختر مندوب', 'يرجى اختيار مندوب أولاً.', 'warning');

    // Settlement is handled by a dedicated flow
    if (paymentForm.type === 'settlement') {
      await handleSettleRepAccount();
      return;
    }

    const amount = Number(paymentForm.amount || 0);
    if (!amount || isNaN(amount) || amount <= 0) return Swal.fire('قيمة غير صحيحة', 'أدخل مبلغًا صالحًا أكبر من صفر.', 'error');

    // Always require a statement/note
    if (!paymentForm.note || String(paymentForm.note).trim() === '') {
      return Swal.fire('حدد البيان', 'يرجى إدخال سبب/بيان المعاملة في الحقل المخصص.', 'warning');
    }

    // Treasury is required for cash collection/payment, but not for penalties (debt-only)
    if (paymentForm.type === 'payment' && !paymentForm.treasuryId) {
      return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة المسؤولة عن المعاملة.', 'warning');
    }

    const isFine = paymentForm.type === 'fine';
    const direction: 'in' | 'out' = isFine ? 'out' : paymentForm.direction;
    const txType = isFine
      ? 'rep_payment_out'
      : (direction === 'in' ? 'rep_payment_in' : 'rep_payment_out');

    const payload: any = {
      type: txType,
      related_to_type: 'rep',
      related_to_id: selectedRepId,
      amount: amount,
      treasuryId: isFine ? null : (paymentForm.treasuryId || null),
      direction,
      details: isFine
        ? { notes: paymentForm.note, subtype: 'rep_penalty' }
        : { notes: paymentForm.note },
      title: '',
      memo: ''
    };
    // include human-friendly title and memo so transaction lists can show descriptive names
    payload.title = getTxLabelEnhanced(payload.type, payload.details);
    payload.memo = paymentForm.note || '';

    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=create`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const js = await res.json();
      if (js.success) {
        Swal.fire('تم التسجيل', 'تم تسجيل المعاملة بنجاح.', 'success');
        // refresh transactions and rep balance
        await fetchRepTransactions();
        // clear form
        setPaymentForm({ amount: '', type: 'payment', direction: 'in', treasuryId: '', note: '' });
      } else {
        Swal.fire('فشل العملية', js.message || 'خطأ أثناء تسجيل المعاملة', 'error');
      }
    } catch (err) { console.error('Create tx error', err); Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error'); }
  };

  const submitPartialReturn = async () => {
    if (!partialReturnOrder || !selectedRepId) return Swal.fire('خطأ', 'بيانات الطلب/المندوب غير محددة', 'error');
    const items = Object.entries(partialReturnInputs).map(([pid, q]) => ({ productId: Number(pid), returnedQuantity: Number(q) })).filter(it => it.returnedQuantity > 0);
    if (items.length === 0) return Swal.fire('اختر كمية', 'الرجاء إدخال كميات المرتجع أولاً', 'warning');

    try {
      const payload = { order_id: partialReturnOrder.id, rep_id: selectedRepId, items, warehouse_id: partialReturnWarehouse || null, notes: partialReturnNotes };
      const res = await fetch(`${API_BASE_PATH}/api.php?module=orders&action=partialReturn`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const js = await res.json();
      if (js.success) {
        Swal.fire('تم', `تمت معالجة المرتجع الجزئي. المبلغ: ${Number(js.returnedValue || 0).toLocaleString()} ${currencySymbol}`, 'success');
        // تحديث rep_journal_orders (fire-and-forget)
        try {
          await fetch(`${API_BASE_PATH}/api.php?module=sales&action=updateJournalOrderStatus`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rep_id: selectedRepId, order_ids: [partialReturnOrder.id], status: 'partial_return' })
          });
        } catch (jErr) { console.warn('updateJournalOrderStatus partial_return failed (non-critical)', jErr); }
        setIsPartialReturnOpen(false);
        setPartialReturnOrder(null);
        await refreshAssignedAndTx();
        // Refresh the rep journal rows so the daily journal reflects the partial return
        try {
          if (selectedRepId) await loadRepJournal(selectedRepId, journalFrom, journalTo);
        } catch (e) { console.error('Failed to refresh rep journal after partial return', e); }
      } else {
        Swal.fire('فشل', js.message || 'فشل معالجة المرتجع الجزئي', 'error');
      }
    } catch (err) { console.error('Partial return error', err); Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error'); }
  };

  const handleSettleRepAccount = async () => {
    if (!canAccessInsuranceTreasury) {
      return Swal.fire('غير مصرح', 'تسوية حساب المندوب متاحة فقط للمستخدم الذي لديه صلاحية الوصول إلى خزينة تأمين المناديب.', 'warning');
    }
    if (!selectedRepId) return Swal.fire('اختر مندوب', 'يرجى اختيار مندوب أولاً.', 'warning');

    const currentBalance = Number(repCashBalance || 0);
    if (isNaN(currentBalance)) {
      return Swal.fire('خطأ', 'تعذر قراءة رصيد المندوب الحالي.', 'error');
    }

    const rep = representatives.find(r => Number(r.id) === Number(selectedRepId));
    const insuranceAmount = rep && rep.insurance_paid ? Number(rep.insurance_amount || 0) : 0;

    // Settlement math (per requested rules):
    // Net cash movement is based on (rep balance + insurance).
    // - If net < 0: rep owes company => collect abs(net) into selected treasury.
    // - If net > 0: company owes rep => pay abs(net) from selected treasury.
    // Insurance itself is then cleared via an internal adjustment (no treasury), so the rep's account reaches zero.
    const netAfterInsurance = currentBalance + (insuranceAmount > 0 ? insuranceAmount : 0);

    if ((!insuranceAmount || insuranceAmount <= 0) && (!currentBalance || currentBalance === 0)) {
      return Swal.fire('لا توجد تسوية', 'رصيد المندوب وتأمينه صفر بالفعل.', 'info');
    }

    // Treasury is only needed if there will be a cash movement.
    if (netAfterInsurance !== 0 && !paymentForm.treasuryId) {
      return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة المسؤولة عن التسوية.', 'warning');
    }

    const defaultNote = 'تسوية / تصفية حساب المندوب';
    const note = (paymentForm.note && String(paymentForm.note).trim() !== '') ? paymentForm.note : defaultNote;

    const balanceText = currentBalance === 0 ? '0' : `${Math.abs(currentBalance).toLocaleString()} ${currencySymbol} ${currentBalance > 0 ? 'له' : 'عليه'}`;
    const netText = netAfterInsurance === 0 ? '0' : `${Math.abs(netAfterInsurance).toLocaleString()} ${currencySymbol} ${netAfterInsurance > 0 ? 'له' : 'عليه'}`;
    const confirmText = `سيتم تنفيذ التسوية.\nالرصيد: ${balanceText}\nالتأمين: ${insuranceAmount.toLocaleString()} ${currencySymbol}\nالصافي بعد التأمين: ${netText}`;

    const r = await Swal.fire({
      title: 'تأكيد التسوية',
      text: confirmText,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'تنفيذ',
      cancelButtonText: 'إلغاء'
    });
    if (!r.isConfirmed) return;

    try {
      // We'll collect created transactions locally so UI can reflect them immediately
      const createdTxs: any[] = [];
      const bal = Number(repCashBalance || 0);
      const ins = (selectedRepData && selectedRepData.insurance_paid) ? Number(selectedRepData.insurance_amount || 0) : 0;

      // Helper to fetch transaction by returned id and push
      const pushCreatedTx = async (resp: any) => {
        if (!resp) return;
        const txId = resp.transaction_id || resp.transaction_id || resp.transaction_id;
        if (txId) {
          try {
            const txRes = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=getById&id=${txId}`);
            const txJs = await txRes.json();
            // Only merge rep-related transactions into the rep ledger UI.
            if (txJs.success && txJs.data && String(txJs.data.related_to_type || '') === 'rep' && String(txJs.data.related_to_id || '') === String(selectedRepId)) {
              createdTxs.push(txJs.data);
            }
          } catch (e) { console.error('Failed to fetch created tx', e); }
        }
      };

      const updateInsurance = async (newAmount: number) => {
        const next = Math.max(0, Number(newAmount || 0));
        const rUpd = await fetch(`${API_BASE_PATH}/api.php?module=users&action=update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: selectedRepId, insurance_paid: next > 0 ? 1 : 0, insurance_amount: next })
        });
        const raw = await rUpd.text();
        let js: any = null;
        try { js = JSON.parse(raw); } catch (e) { js = { success: false, message: raw }; }
        if (!js.success) throw new Error(js.message || 'فشل تحديث بيانات التأمين');
        setRepresentatives(prev => prev.map(p => Number(p.id) === Number(selectedRepId) ? { ...p, insurance_paid: next > 0 ? 1 : 0, insurance_amount: next } : p));
      };

      const createTx = async (payload: any, failMsg: string) => {
        // Ensure title/memo present for server record
        try {
          if (!payload.title && payload.type) payload.title = getTxLabelEnhanced(payload.type, payload.details || {});
          if (!payload.memo && payload.details && (payload.details.notes || payload.details.note)) payload.memo = payload.details.notes || payload.details.note || '';
        } catch (e) { }

        const res = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const raw = await res.text();
        let js: any = null;
        try { js = JSON.parse(raw); } catch (e) { js = { success: false, message: raw }; }
        if (!js.success) {
          throw new Error(js.message || failMsg);
        }
        await pushCreatedTx(js);
        return js;
      };

      // 1) Apply insurance against debt (accounting-only, no treasury), then settle remaining balance with cash,
      // 2) Return any remaining insurance to rep (cash, but NOT rep-related since insurance deposit isn't in rep ledger).
      const owe = bal < 0 ? Math.abs(bal) : 0;
      const appliedFromInsurance = owe > 0 ? Math.min(ins, owe) : 0;
      const remainingDebt = owe - appliedFromInsurance;
      const remainingInsurance = ins - appliedFromInsurance;

      // Apply insurance to rep debt if needed
      if (appliedFromInsurance > 0) {
        await createTx(
          {
            type: 'rep_payment_in',
            related_to_type: 'rep',
            related_to_id: selectedRepId,
            amount: appliedFromInsurance,
            treasuryId: null,
            direction: 'in',
            details: { notes: 'استخدام التأمين لتصفية جزء/كل الدين', subtype: 'rep_insurance_apply' }
          },
          'فشل تطبيق التأمين على الدين'
        );
      }

      // Settle rep balance with cash movements
      if (bal > 0) {
        // company owes rep: pay rep's balance from treasury (rep-related)
        if (!paymentForm.treasuryId) return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة المسؤولة عن الدفع.', 'warning');
        await createTx(
          {
            type: 'rep_settlement',
            related_to_type: 'rep',
            related_to_id: selectedRepId,
            amount: Math.abs(bal),
            treasuryId: paymentForm.treasuryId || null,
            direction: 'out',
            details: { notes: note, subtype: 'rep_settlement', insurance_amount: ins }
          },
          'فشل تنفيذ الدفع للمندوب'
        );
      } else if (remainingDebt > 0) {
        // rep owes company: collect remaining debt into treasury (rep-related)
        if (!paymentForm.treasuryId) return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة لتحصيل المبلغ المتبقي.', 'warning');
        await createTx(
          {
            type: 'rep_settlement',
            related_to_type: 'rep',
            related_to_id: selectedRepId,
            amount: remainingDebt,
            treasuryId: paymentForm.treasuryId || null,
            direction: 'in',
            details: { notes: 'تحصيل المتبقي بعد استخدام التأمين', subtype: 'rep_settlement', insurance_amount: ins }
          },
          'فشل تحصيل المبلغ المتبقي'
        );
      }

      // Return remaining insurance to rep (cash movement but not rep ledger)
      let insuranceAfterSettlement = remainingInsurance;
      if (remainingInsurance > 0) {
        if (!paymentForm.treasuryId) return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة المسؤولة عن رد التأمين.', 'warning');
        await createTx(
          {
            type: 'payment_out',
            related_to_type: 'none',
            related_to_id: null,
            amount: remainingInsurance,
            treasuryId: paymentForm.treasuryId || null,
            direction: 'out',
            details: { notes: 'رد المتبقي من تأمين المندوب', subtype: 'rep_insurance_return', rep_id: Number(selectedRepId) }
          },
          'فشل رد المبلغ المتبقي من التأمين'
        );

        // After returning the remaining insurance, it should be cleared.
        insuranceAfterSettlement = 0;
      }

      // Update insurance fields to reflect what remains
      await updateInsurance(insuranceAfterSettlement);

      // Ensure UI reflects the new transactions immediately: prepend createdTxs and recompute balance
      if (createdTxs.length > 0) {
        setRepTransactions(prev => {
          const merged = [...createdTxs, ...prev];
          // recompute balance from merged txs
          const bal = merged.reduce((s: any, t: any) => s + Number(t.amount || 0), 0);
          setRepresentatives(prevReps => prevReps.map(p => Number(p.id) === Number(selectedRepId) ? { ...p, balance: bal } : p));
          return merged;
        });
      } else {
        // no created txs (unlikely) — still clear local txs and reset balance
        setRepTransactions([]);
        setRepresentatives(prev => prev.map(p => Number(p.id) === Number(selectedRepId) ? { ...p, balance: 0 } : p));
      }

      Swal.fire('تمت التسوية', 'تمت تصفية حساب المندوب بنجاح.', 'success');
      // Refresh transactions from server (may reflect new txs); UI already shows updated state until fetch completes
      await fetchRepTransactions();
      // Refresh reps list to get server-side computed balances (same technique used in FinanceModule)
      await fetchReps();
      setPaymentForm(prev => ({ ...prev, amount: '', note: '', type: 'payment' }));
    } catch (err) {
      console.error('Settle rep error', err);
      Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error');
    }
  };

  const selectedRepData = representatives.find(r => r.id === selectedRepId);
  const selectedRepCustody = selectedRepId ? (repAssignedOrders || []).filter(o => Number(o.rep_id) === Number(selectedRepId)) : [];
  const [isPartialReturnOpen, setIsPartialReturnOpen] = useState(false);
  const [partialReturnOrder, setPartialReturnOrder] = useState<any>(null);
  const [partialReturnInputs, setPartialReturnInputs] = useState<{ [productId: string]: number }>({});
  const [partialReturnWarehouse, setPartialReturnWarehouse] = useState<number | ''>('');
  const [partialReturnNotes, setPartialReturnNotes] = useState<string>('');
  const repCashIn = repTransactions.reduce((s: any, t: any) => s + (Number(t.amount || 0) > 0 ? Number(t.amount || 0) : 0), 0);
  const repCashOut = repTransactions.reduce((s: any, t: any) => s + (Number(t.amount || 0) < 0 ? Math.abs(Number(t.amount || 0)) : 0), 0);
  const repCashBalance = repTransactions.reduce((s: any, t: any) => s + Number(t.amount || 0), 0);

  // In settlement mode, auto-fill the amount with the remaining balance after applying insurance.
  useEffect(() => {
    if (paymentForm.type !== 'settlement') return;
    if (!selectedRepId) {
      if (paymentForm.amount !== '') setPaymentForm(prev => ({ ...prev, amount: '' }));
      return;
    }
    const insuranceAmount = (selectedRepData && selectedRepData.insurance_paid) ? Number(selectedRepData.insurance_amount || 0) : 0;
    const bal = Number(repCashBalance || 0);
    const net = bal + (insuranceAmount > 0 ? insuranceAmount : 0);
    const nextAmount = String(Math.abs(net || 0));
    if (paymentForm.amount !== nextAmount) {
      setPaymentForm(prev => ({ ...prev, amount: nextAmount }));
    }
  }, [paymentForm.type, selectedRepId, repCashBalance, selectedRepData, paymentForm.amount]);

  useEffect(() => {
    if (!selectedRepId) return;
    const fetchAssigned = async () => {
      try {
        const r = await fetch(`${API_BASE_PATH}/api.php?module=orders&action=getByRep&rep_id=${selectedRepId}&status=with_rep`);
        const jr = await r.json();
        if (jr.success) {
          // filter orders assigned to this rep
          setRepAssignedOrders(jr.data || []);
        }
      } catch (e) { console.error('Failed to fetch rep assigned orders', e); }
    };
    fetchAssigned();
    fetchRepTransactions();
  }, [selectedRepId]);

  const refreshAssignedAndTx = async () => {
    if (!selectedRepId) return;
    try {
      const r = await fetch(`${API_BASE_PATH}/api.php?module=orders&action=getByRep&rep_id=${selectedRepId}&status=with_rep`);
      const jr = await r.json();
      if (jr.success) setRepAssignedOrders(jr.data || []);
    } catch (e) { console.error('Failed to refresh assigned orders', e); }
    await fetchRepTransactions();
  };

  useEffect(() => {
    if (view !== 'rep-performance') return;
    fetchPerformanceReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, perfMode, perfDate, perfMonth, perfYear, representatives.length]);

  // Daily reconciliation state
  const [cycleDate, setCycleDate] = useState<string>(todayISO);
  const [dailySummary, setDailySummary] = useState<any>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);

  const fetchDailySummary = async (repId: number, dateIso: string) => {
    setIsSummaryLoading(true);
    try {
      const startDate = dateIso;
      const endDate = dateIso;

      // 1) orders for the day
      const oRes = await fetch(`${API_BASE_PATH}/api.php?module=orders&action=getByRep&rep_id=${repId}&start_date=${startDate}&end_date=${endDate}`);
      const oJs = await oRes.json();
      const todaysOrders = (oJs && oJs.success) ? (oJs.data || []) : [];

      // 2) all orders assigned to rep (to compute old orders before date)
      const allAssignedRes = await fetch(`${API_BASE_PATH}/api.php?module=orders&action=getByRep&rep_id=${repId}`);
      const allAssignedJs = await allAssignedRes.json();
      const allAssigned = (allAssignedJs && allAssignedJs.success) ? (allAssignedJs.data || []) : [];
      const oldOrders = allAssigned.filter((o: any) => new Date(o.created_at) < new Date(startDate + 'T00:00:00'));

      // 3) transactions for rep
      const tRes = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=getByRelated&related_to_type=rep&related_to_id=${repId}`);
      const tJs = await tRes.json();
      const allTx = (tJs && tJs.success) ? (tJs.data || []) : [];

      const dayStart = new Date(startDate + 'T00:00:00');
      const dayEnd = new Date(endDate + 'T23:59:59');

      const openingBalance = allTx.filter((tx: any) => new Date(tx.transaction_date) < dayStart).reduce((s: any, tx: any) => s + Number(tx.amount || 0), 0);
      const todaysTx = allTx.filter((tx: any) => { const d = new Date(tx.transaction_date); return d >= dayStart && d <= dayEnd; });
      const accountToday = todaysTx.reduce((s: any, tx: any) => s + Number(tx.amount || 0), 0);

      const delivered = todaysOrders.filter((o: any) => (o.status || '') === 'delivered');
      const returned = todaysOrders.filter((o: any) => (o.status || '') === 'returned');
      const postponed = todaysOrders.filter((o: any) => (o.status || '') === 'postponed' || (o.status || '') === 'in_delivery');

      const sumOrderValue = (orders: any[]) => orders.reduce((s: any, o: any) => s + Number(o.total || o.total_amount || 0), 0);
      const sumOrderPieces = (orders: any[]) => orders.reduce((s: any, o: any) => s + (Array.isArray(o.products) ? o.products.reduce((ss: any, p: any) => ss + Number(p.quantity || 0), 0) : 0), 0);

      const partialDeliveryAmount = todaysTx.filter((tx: any) => {
        const d = parseTxDetails(tx.details);
        return (d?.action === 'partial_delivered' || d?.subtype === 'partial_delivered' || (d?.notes || '').toString().toLowerCase().includes('partial_delivered'));
      }).reduce((s: any, tx: any) => s + Math.abs(Number(tx.amount || 0)), 0);
      const partialReturnAmount = todaysTx.filter((tx: any) => {
        const d = parseTxDetails(tx.details);
        return (d?.action === 'partial_returned' || d?.subtype === 'partial_return' || d?.subtype === 'partial_returned' || (d?.notes || '').toString().toLowerCase().includes('partial_return'));
      }).reduce((s: any, tx: any) => s + Math.abs(Number(tx.amount || 0)), 0);

      const summary = {
        date: dateIso,
        openingBalance,
        oldOrdersCount: oldOrders.length,
        oldPieces: sumOrderPieces(oldOrders),
        todaysOrdersCount: delivered.length,
        todaysPieces: sumOrderPieces(delivered),
        totalDeliveredValue: sumOrderValue(delivered),
        prepaid: todaysTx.filter((tx: any) => (tx.type || tx.tx_type || '').includes('rep_payment_in')).reduce((s: any, tx: any) => s + Number(tx.amount || 0), 0),
        accountToday,
        deliveredCount: delivered.length,
        deliveredAmount: sumOrderValue(delivered),
        returnedCount: returned.length,
        returnedAmount: sumOrderValue(returned),
        partialDeliveryAmount: partialDeliveryAmount,
        partialReturnAmount: partialReturnAmount,
        remaining: null,
        postponedCount: postponed.length,
        postponedOrders: postponed,
      };

      // remaining: openingBalance + accountToday - deliveredAmount + returnedAmount
      summary.remaining = summary.openingBalance + summary.accountToday - summary.totalDeliveredValue + summary.returnedAmount;

      setDailySummary(summary);
    } catch (e) {
      console.error('Failed to fetch daily summary', e);
      setDailySummary(null);
    } finally {
      setIsSummaryLoading(false);
    }
  };

  const handleApplySummarySettlement = async () => {
    if (!selectedRepId) return Swal.fire('اختر مندوب', 'يرجى اختيار مندوب أولاً.', 'warning');
    if (!dailySummary) return Swal.fire('لا توجد بيانات', 'يرجى تحميل ملخص اليوم أولاً.', 'warning');

    const remaining = Number(dailySummary.remaining || 0);
    if (!remaining || remaining === 0) return Swal.fire('لا توجد تسوية', 'لا يوجد مبلغ متبقي للتسوية اليوم.', 'info');

    if (!paymentForm.treasuryId) return Swal.fire('اختر الخزينة', 'يرجى اختيار الخزينة لتنفيذ حركة الصندوق ضمن التسوية.', 'warning');

    const amount = Math.abs(remaining);
    const direction: 'in' | 'out' = remaining < 0 ? 'in' : 'out';

    const r = await Swal.fire({
      title: 'تأكيد تسوية ملخص اليوم',
      html: `سيتم تنفيذ تسوية بناءً على ملخص اليوم بقيمة <b>${amount.toLocaleString()}</b> ${currencySymbol} (<b>${direction === 'in' ? 'تحصيل من المندوب' : 'دفع للمندوب'}</b>).`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'تنفيذ',
      cancelButtonText: 'إلغاء'
    });
    if (!r.isConfirmed) return;

    try {
      const payload = {
        type: 'rep_settlement',
        related_to_type: 'rep',
        related_to_id: selectedRepId,
        amount,
        treasuryId: paymentForm.treasuryId || null,
        direction,
        details: { notes: `تسوية يومية بتاريخ ${cycleDate}`, subtype: 'daily_summary_settlement' }
      };
      const res = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=create`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const js = await res.json();
      if (js.success) {
        Swal.fire('تمت التسوية', 'تم تنفيذ تسوية ملخص اليوم بنجاح.', 'success');
        await fetchRepTransactions();
        setDailySummary(null);
      } else {
        Swal.fire('فشل العملية', js.message || 'فشل تنفيذ التسوية من الملخص', 'error');
      }
    } catch (err) {
      console.error('Apply summary settlement error', err);
      Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم.', 'error');
    }
  };

  const exportDailySummaryCSV = () => {
    if (!dailySummary) return Swal.fire('لا توجد بيانات', 'يرجى تحميل ملخص اليوم أولاً.', 'warning');
    try {
      const rows: any[] = [];
      rows.push(['الحقل', 'القيمة']);
      rows.push(['التاريخ', dailySummary.date || '']);
      rows.push(['رصيد الافتتاح', Number(dailySummary.openingBalance || 0).toString()]);
      rows.push(['عدد الاوردرات القديمة', String(dailySummary.oldOrdersCount || 0)]);
      rows.push(['قطع قديمة', String(dailySummary.oldPieces || 0)]);
      rows.push(['استلام اليوم (عدد)', String(dailySummary.todaysOrdersCount || 0)]);
      rows.push(['قيمة المسلّم اليوم', Number(dailySummary.totalDeliveredValue || 0).toString()]);
      rows.push(['المبالغ المستلمة اليوم', Number(dailySummary.prepaid || 0).toString()]);
      rows.push(['مجموع التسليم الجزئي (قيمة)', Number(dailySummary.partialDeliveryAmount || 0).toString()]);
      rows.push(['مجموع المرتجع الجزئي (قيمة)', Number(dailySummary.partialReturnAmount || 0).toString()]);
      rows.push(['المبلغ المرتجع اليوم', Number(dailySummary.returnedAmount || 0).toString()]);
      rows.push(['المنقوص/المتبقي', Number(dailySummary.remaining || 0).toString()]);
      rows.push(['الاوردرات المؤجلة (عدد)', String(dailySummary.postponedCount || 0)]);

      if (Array.isArray(dailySummary.postponedOrders) && dailySummary.postponedOrders.length > 0) {
        rows.push([]);
        rows.push(['الاوردرات المؤجلة — تفاصيل']);
        rows.push(['رقم الاوردر', 'العميل', 'قيمة', 'الحالة']);
        for (const o of dailySummary.postponedOrders) {
          rows.push([o.order_number || o.orderNumber || ('#' + (o.id || '')), o.customer_name || o.customerName || '', String(o.total || o.total_amount || 0), o.status || '']);
        }
      }

      const esc = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const csv = rows.map(r => Array.isArray(r) ? r.map(esc).join(',') : (r ? esc(r) : '')).join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const fname = `rep_${selectedRepId || 'unknown'}_daily_summary_${dailySummary.date || todayISO}.csv`;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Export CSV error', e);
      Swal.fire('خطأ', 'فشل تصدير CSV.', 'error');
    }
  };

  return (
    <div className="space-y-6 transition-colors duration-300">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white">إدارة المناديب</h2>
          <p className="text-sm text-muted font-medium">متابعة أداء المناديب وعهدتهم ومعاملاتهم</p>
        </div>
        <div className="flex gap-1 p-1.5 rounded-2xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
          <button onClick={handleOpenAuditModal} className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black bg-indigo-600 text-white hover:opacity-90 transition-all shadow-sm"><RefreshCcw size={16} /> تدقيق ومطابقة الأرصدة</button>
          <button onClick={() => handleOpenModal(null)} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-green-600 text-white hover:opacity-90"><PlusCircle size={16} /> إضافة مندوب</button>
          <button onClick={() => setView('list')} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${view === 'list' ? 'bg-accent text-white shadow-md' : 'text-muted hover:bg-slate-50 dark:hover:bg-slate-700'}`}><Users size={16} /> قائمة المناديب</button>
          <button onClick={() => setView('rep-cycle')} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${view === 'rep-cycle' ? 'bg-accent text-white shadow-md' : 'text-muted hover:bg-slate-50 dark:hover:bg-slate-700'}`}><Wallet size={16} /> يوميات المندوب</button>
          <button onClick={() => setView('rep-performance')} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${view === 'rep-performance' ? 'bg-accent text-white shadow-md' : 'text-muted hover:bg-slate-50 dark:hover:bg-slate-700'}`}><ShoppingCart size={16} /> أداء المناديب</button>
        </div>
      </div>

      {view === 'list' && (
        <div className="rounded-3xl shadow-sm border border-card overflow-hidden animate-in fade-in card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
          <div className="p-4 border-b dark:border-slate-700 flex items-center justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/30">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-muted w-4 h-4" />
              <input
                type="text"
                placeholder="بحث بالاسم أو رقم الهاتف..."
                className="w-full pr-10 pl-4 py-2.5 bg-white dark:bg-slate-900 border-none rounded-2xl text-sm focus:ring-2 ring-blue-500/20 text-slate-900 dark:text-white text-right"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-white">قائمة المناديب المسجلين</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/50 text-muted">
                <tr>
                  <th className="px-6 py-4 font-bold">اسم المندوب</th>
                  <th className="px-6 py-4 font-bold">رقم الهاتف</th>
                  <th className="px-6 py-4 font-bold">مبلغ التأمين</th>
                  <th className="px-6 py-4 font-bold">الرصيد</th>
                  <th className="px-6 py-4 font-bold text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-slate-700 text-slate-700 dark:text-slate-300">
                {filteredReps.map((rep: any) => {
                  const repBal = Number(rep.balance ?? 0);
                  const repIns = Number(rep.insurance_amount ?? 0);
                  const hasInsurance = (!!rep.insurance_paid && repIns > 0) || repIns > 0;
                  const hasNonZeroBalance = Number.isFinite(repBal) && Math.abs(repBal) > 0.000001;
                  const canDelete = !hasInsurance && !hasNonZeroBalance;
                  const deleteReason = hasInsurance
                    ? `لا يمكن الحذف: لديه تأمين ${repIns.toLocaleString()} ${currencySymbol}`
                    : (hasNonZeroBalance ? `لا يمكن الحذف: الرصيد ${repBal.toLocaleString()} ${currencySymbol}` : 'حذف');

                  return (
                    <tr key={rep.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="px-6 py-4 font-bold">{rep.name}</td>
                      <td className="px-6 py-4 text-xs">{rep.phone}</td>
                      <td className="px-6 py-4 text-sm font-black">{rep.insurance_amount ? Number(rep.insurance_amount).toLocaleString() : '—'} {currencySymbol}</td>
                      <td className="px-6 py-4 text-sm font-black">
                        {Math.abs(Number(rep.balance || 0)).toLocaleString()} {currencySymbol}{' '}
                        <span className="text-sm font-bold" style={{ color: (rep.balance > 0 ? 'green' : (rep.balance < 0 ? 'red' : '#666')) }}>{rep.balance > 0 ? 'له' : (rep.balance < 0 ? 'عليه' : '')}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleDelete(rep.id)}
                            disabled={!canDelete}
                            className={`p-2 rounded-xl transition-all ${canDelete ? 'text-muted hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30' : 'opacity-50 cursor-not-allowed text-muted'}`}
                            title={deleteReason}
                          >
                            <Trash2 size={16} />
                          </button>
                          <button onClick={() => openSettle(rep)} disabled={!canAccessInsuranceTreasury} className={`p-2 rounded-xl transition-all ${canAccessInsuranceTreasury ? 'text-muted hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20' : 'cursor-not-allowed opacity-40 text-muted'}`} title={canAccessInsuranceTreasury ? 'تسوية' : 'تتطلب صلاحية الوصول إلى خزينة تأمين المناديب'}><Wallet size={16} /></button>
                          <button onClick={() => handleOpenModal(rep)} className="p-2 text-muted hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/30 rounded-xl transition-all" title="تعديل"><Edit size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === 'custody' && (
        <div className="p-8 rounded-3xl border border-card shadow-sm animate-in zoom-in duration-300 card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 max-w-sm">
              <label className="text-xs font-bold text-muted mr-2">اختر مندوب لعرض عهدته</label>
              <CustomSelect
                value={String(selectedRepId || '')}
                onChange={v => setSelectedRepId(v ? Number(v) : null)}
                options={[{ value: '', label: '-- اختر مندوب --' }, ...representatives.map((rep: any) => ({ value: String(rep.id), label: rep.name }))]}
                className="w-full mt-1"
              />
            </div>
          </div>

          {selectedRepId && selectedRepData ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-in fade-in">
              <div>
                <h4 className="font-bold mb-4">عهدة البضاعة</h4>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border dark:border-slate-700">
                  {repAssignedOrders.length > 0 ? (
                    <div>

                      {isPartialReturnOpen && partialReturnOrder && (
                        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                          <div className="w-full max-w-2xl rounded-[2rem] shadow-2xl overflow-hidden border border-card card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
                            <div className="p-5 border-b flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
                              <h3 className="font-black">مرتجع جزئي للطلب #{partialReturnOrder.orderNumber}</h3>
                              <button onClick={() => setIsPartialReturnOpen(false)} className="text-slate-400 hover:text-rose-500"><X size={20} /></button>
                            </div>
                            <div className="p-6 space-y-4">
                              <div className="grid grid-cols-1 gap-3">
                                <div className="text-sm text-slate-500">اختر المستودع لإعادة الكميات (اختياري)</div>
                                <CustomSelect
                                  value={String(partialReturnWarehouse || '')}
                                  onChange={v => setPartialReturnWarehouse(v ? Number(v) : '')}
                                  options={[{ value: '', label: '-- لا توجد إعادة إلى مستودع --' }, ...warehouses.map((w: any) => ({ value: String(w.id), label: w.name }))]}
                                  className="w-full"
                                />
                              </div>
                              <div className="border rounded-2xl overflow-auto max-h-72">
                                <table className="w-full text-right text-sm">
                                  <thead className="bg-slate-50 dark:bg-slate-900/50 text-muted">
                                    <tr><th className="p-3">الصنف</th><th className="p-3">الموجود</th><th className="p-3">سعر الوحدة</th><th className="p-3">كمية المرتجع</th></tr>
                                  </thead>
                                  <tbody className="divide-y dark:divide-slate-700">
                                    {(partialReturnOrder.products || []).map((p: any) => (
                                      <tr key={p.productId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                                        <td className="p-3">{p.name}</td>
                                        <td className="p-3">{p.quantity}</td>
                                        <td className="p-3">{Number(p.price || p.price_per_unit || 0).toLocaleString()}</td>
                                        <td className="p-3"><input type="number" min={0} max={p.quantity} value={partialReturnInputs[String(p.productId)] || 0} onChange={e => setPartialReturnInputs(prev => ({ ...prev, [String(p.productId)]: Math.max(0, Math.min(Number(e.target.value || 0), Number(p.quantity || 0))) }))} className="w-24 bg-slate-50 dark:bg-slate-900 border-none rounded-xl py-2 px-3 text-sm" /></td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              <div>
                                <label className="text-xs font-bold text-slate-500">ملاحظات</label>
                                <input value={partialReturnNotes} onChange={e => setPartialReturnNotes(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm mt-1" />
                              </div>
                              <div className="flex gap-2 justify-end">
                                <button onClick={() => setIsPartialReturnOpen(false)} className="px-4 py-2 rounded-2xl border">إلغاء</button>
                                <button onClick={submitPartialReturn} className="px-4 py-2 rounded-2xl bg-blue-600 text-white font-black">تنفيذ المرتجع الجزئي</button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                      <p className="text-sm font-bold mb-2">الاوردرات المسندة لهذا المندوب:</p>
                      <ul className="space-y-2">
                        {repAssignedOrders.map((order: any) => (
                          <li key={order.id} className="flex justify-between items-center p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                            <div>
                              <div className="font-medium text-sm">#{order.orderNumber} - {order.customerName}</div>
                              <div className="text-xs text-muted">{order.phone1}</div>
                              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap gap-2">
                                <span>المبلغ: {Number(order.total || order.total_amount || 0).toLocaleString()} {currencySymbol}</span>
                                <span>القطع: {order.products?.reduce((s: any, p: any) => s + (Number(p.quantity || 0)), 0) || 0}</span>
                                <span>المتبقي: {Number(order.remainingPieces || order.remaining_pieces || order.remaining_qty || (order.products?.reduce((s: any, p: any) => s + (Number(p.quantity || 0)), 0) || 0)).toLocaleString()}</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="font-bold text-sm">{order.products?.reduce((s: any, p: any) => s + (Number(p.quantity || 0)), 0)} قطعة</div>
                              <button onClick={() => { setPartialReturnOrder(order); setPartialReturnInputs(Object.fromEntries((order.products || []).map((p: any) => [p.productId, 0]))); setPartialReturnWarehouse(''); setPartialReturnNotes(''); setIsPartialReturnOpen(true); }} className="px-3 py-1 bg-amber-100 text-amber-800 rounded-lg text-xs font-bold hover:bg-amber-200">مرتجع جزئي</button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="text-center text-xs text-muted p-4">لا توجد بضاعة في عهدة هذا المندوب حالياً.</p>
                  )}
                </div>
              </div>
              <div>
                <h4 className="font-bold mb-4">العهدة النقدية</h4>
                <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border dark:border-slate-700">
                  {repTransactions.length > 0 ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border dark:border-slate-700">
                          <div className="text-muted">تحصيل من المندوب</div>
                          <div className="font-black text-emerald-600">{repCashIn.toLocaleString()} {currencySymbol}</div>
                        </div>
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border dark:border-slate-700">
                          <div className="text-muted">دفعات للمندوب</div>
                          <div className="font-black text-rose-600">{repCashOut.toLocaleString()} {currencySymbol}</div>
                        </div>
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border dark:border-slate-700">
                          <div className="text-muted">الرصيد الصافي</div>
                          <div className="font-black">{repCashBalance.toLocaleString()} {currencySymbol}</div>
                        </div>
                      </div>
                      <div className="border-t dark:border-slate-700 pt-3">
                        <div className="text-xs font-bold mb-2">آخر الحركات</div>
                        <div className="space-y-2">
                          {repTransactions.slice(0, 5).map((t: any) => {
                            const details = parseTxDetails(t.details);
                            const label = t._label || getTxLabelEnhanced(t.type || t.tx_type || '', details);
                            const note = details.note || details.notes || t.note || '-';
                            return (
                              <div key={t.id} className="flex justify-between text-xs">
                                <div>
                                  <div className="font-bold">{label}</div>
                                  <div className="text-muted">{note}</div>
                                </div>
                                <div className="font-black" style={{ color: Number(t.amount || 0) >= 0 ? 'green' : 'red' }}>
                                  {Number(t.amount || 0).toLocaleString()} {currencySymbol}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted">لا توجد حركات مالية لهذا المندوب.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center p-10 text-muted">
              <Box size={48} className="mx-auto opacity-20 mb-4" />
              <p className="font-bold">يرجى اختيار مندوب لعرض تفاصيل عهدته الحالية.</p>
            </div>
          )}
        </div>
      )}

      {view === 'transactions' && (
        selectedRepData ? (
          <div className="p-8 rounded-3xl border border-card shadow-sm animate-in zoom-in duration-300 card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">سجل معاملات المندوب: {selectedRepData.name}</h3>
            <p className="text-sm text-muted mb-6">عرض مفصل لجميع المعاملات التي قام بها المندوب، بما في ذلك فواتير المبيعات، المتحصلات النقدية، والمرتجعات.</p>
            {repTransactions.length === 0 ? (
              <div className="p-10 border-2 border-dashed rounded-2xl text-center text-muted">لا توجد معاملات مسجلة لهذا المندوب.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-900/50 text-muted">
                    <tr>
                      <th className="px-6 py-3 font-bold">التاريخ</th>
                      <th className="px-6 py-3 font-bold">النوع</th>
                      <th className="px-6 py-3 font-bold">المبلغ</th>
                      <th className="px-6 py-3 font-bold">الملاحظات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-700 text-slate-700 dark:text-slate-300">
                    {repTransactions.map((t: any) => {
                      const details = parseTxDetails(t.details);
                      const label = t._label || getTxLabelEnhanced(t.type || t.tx_type || '', details);
                      const note = details.note || details.notes || t.note || '-';
                      const when = t.transaction_date || t.created_at || t.createdAt || t.date || t.ts || Date.now();
                      return (
                        <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                          <td className="px-6 py-4 text-xs">{new Date(when).toLocaleString()}</td>
                          <td className="px-6 py-4 text-sm font-medium">{label}</td>
                          <td className="px-6 py-4 text-sm font-black" style={{ color: Number(t.amount || 0) >= 0 ? 'green' : 'red' }}>{Number(t.amount || 0).toLocaleString()} {currencySymbol}</td>
                          <td className="px-6 py-4 text-xs">{note}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 rounded-3xl border text-center animate-in zoom-in duration-300 card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <UserCheck className="w-16 h-16 mx-auto mb-4 opacity-20 text-blue-500" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">سجل معاملات المندوب</h3>
            <p className="text-sm max-w-md mx-auto">يرجى اختيار مندوب من <button onClick={() => setView('list')} className="text-blue-600 font-bold hover:underline">قائمة المناديب</button> لعرض سجل معاملاته.</p>
          </div>
        )
      )}

      {view === 'rep-performance' && (
        <div className="p-8 rounded-3xl border border-card shadow-sm animate-in zoom-in duration-300 card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">أداء المناديب</h3>
            <button
              type="button"
              onClick={fetchPerformanceReport}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-accent text-white hover:opacity-90"
              disabled={perfLoading}
            >
              <RefreshCcw size={16} /> تحديث
            </button>
          </div>
          <p className="text-sm text-muted mb-6">تقرير استلام/تسليم/مرتجع المناديب حسب الفترة، مع أفضل 10 مناديب.</p>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <div className="space-y-1">
              <label className="text-xs font-bold text-muted mr-2">الفترة</label>
              <CustomSelect
                value={perfMode}
                onChange={v => setPerfMode(v as any)}
                options={[{ value: 'date', label: 'تاريخ محدد' }, { value: 'day', label: 'يوم' }, { value: 'week', label: 'أسبوع' }, { value: 'month', label: 'شهر' }, { value: 'year', label: 'سنة' }]}
                className="w-full"
              />
            </div>

            {(perfMode === 'date' || perfMode === 'day' || perfMode === 'week') && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted mr-2">التاريخ</label>
                <input type="date" value={perfDate} onChange={(e) => setPerfDate(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
              </div>
            )}

            {perfMode === 'month' && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted mr-2">الشهر</label>
                <input type="month" value={perfMonth} onChange={(e) => setPerfMonth(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
              </div>
            )}

            {perfMode === 'year' && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted mr-2">السنة</label>
                <input type="number" value={perfYear} onChange={(e) => setPerfYear(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-muted mr-2">المندوب</label>
              <CustomSelect
                value={String(perfRepId || 'all')}
                onChange={v => setPerfRepId(v)}
                options={[{ value: 'all', label: 'الكل' }, ...representatives.map((rep: any) => ({ value: String(rep.id), label: rep.name }))]}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2">
              <div className="overflow-x-auto bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border dark:border-slate-700">
                {perfLoading ? (
                  <div className="text-xs text-muted">جاري تحميل التقرير...</div>
                ) : (
                  <table className="w-full text-right text-sm">
                    <thead className="text-muted">
                      <tr>
                        <th className="py-2 font-bold">المندوب</th>
                        <th className="py-2 font-bold">استلام</th>
                        <th className="py-2 font-bold">تسليم</th>
                        <th className="py-2 font-bold">مرتجع</th>
                        <th className="py-2 font-bold">في العهدة</th>
                        <th className="py-2 font-bold">نسبة المرتجع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-slate-700">
                      {(perfRepId === 'all' ? perfRows : perfRows.filter(r => String(r.repId) === String(perfRepId))).map((row: any) => (
                        <tr key={row.repId} className="hover:bg-white/60 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2 font-bold">{row.repName}</td>
                          <td className="py-2">{row.total}</td>
                          <td className="py-2">{row.delivered} <span className="text-[10px] text-muted">({row.deliveredPct}%)</span></td>
                          <td className="py-2">{row.returned} <span className="text-[10px] text-muted">({row.returnedPct}%)</span></td>
                          <td className="py-2">{row.withRep} <span className="text-[10px] text-muted">({row.withRepPct}%)</span></td>
                          <td className="py-2 font-black">{row.returnRate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="md:col-span-1">
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border dark:border-slate-700">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-black">أفضل 10 مناديب</h4>
                  <span className="text-[10px] text-muted">حسب عدد التسليم</span>
                </div>
                {perfTop10.length === 0 ? (
                  <div className="text-xs text-muted">لا توجد بيانات.</div>
                ) : (
                  <div className="space-y-2">
                    {perfTop10.map((r: any, idx: number) => (
                      <div key={r.repId} className="flex justify-between items-center text-xs p-2 bg-white dark:bg-slate-800 rounded-xl border dark:border-slate-700">
                        <div>
                          <div className="font-bold">#{idx + 1} {r.repName}</div>
                          <div className="text-muted">نسبة المرتجع: {r.returnRate}%</div>
                        </div>
                        <div className="font-black text-emerald-600">{r.delivered} تسليم</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {view === 'rep-cycle' && (
        <div className="animate-in zoom-in duration-300 space-y-4">

          {/* ─── فلاتر البحث ─── */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
            <h3 className="text-base font-black text-slate-800 dark:text-white mb-4 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-500" /> يوميات المندوب
            </h3>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="text-xs font-bold text-slate-500 block mb-1">المندوب</label>
                <CustomSelect
                  value={String(journalRepId || '')}
                  onChange={v => { setJournalRepId(v === 'all' ? 'all' : (v ? Number(v) : null)); setRepJournalRows([]); }}
                  options={[{ value: 'all', label: '-- كل المناديب --' }, ...representatives.map((r: any) => ({ value: String(r.id), label: r.name }))]}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 block mb-1">من</label>
                <input
                  type="date" value={journalFrom}
                  onChange={e => setJournalFrom(e.target.value)}
                  className="border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-500 block mb-1">إلى</label>
                <input
                  type="date" value={journalTo}
                  onChange={e => setJournalTo(e.target.value)}
                  className="border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                disabled={journalRepId === null || repJournalLoading}
                onClick={() => { if (journalRepId !== null) loadRepJournal(journalRepId, journalFrom, journalTo); }}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-sm font-black transition-colors"
              >
                {repJournalLoading
                  ? <RefreshCcw className="w-4 h-4 animate-spin" />
                  : <Eye className="w-4 h-4" />}
                عرض اليوميات
              </button>
              <button type="button" className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-600 hover:bg-blue-50 transition-colors"
                onClick={() => { const today = formatLocalDate(); setJournalFrom(today); setJournalTo(today); }}>اليوم</button>
              <button type="button" className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-600 hover:bg-blue-50 transition-colors"
                onClick={() => { setJournalFrom(getDaysAgo(7)); setJournalTo(formatLocalDate()); }}>آخر أسبوع</button>
              <button type="button" className="px-3 py-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-xl text-xs font-bold text-slate-600 hover:bg-blue-50 transition-colors"
                onClick={() => { setJournalFrom(getFirstDayOfMonth()); setJournalTo(formatLocalDate()); }}>هذا الشهر</button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300 select-none">
                <input
                  type="checkbox"
                  checked={journalOnlyOpen}
                  onChange={e => setJournalOnlyOpen(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                عرض اليوميات المفتوحة فقط
              </label>
            </div>
          </div>

          {/* ─── ملخص الفترة (تم نقله من SalesDailyClose) ─── */}
          {!repJournalLoading && journalRepId !== null && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm overflow-hidden relative group">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-50 dark:bg-indigo-900/30 rounded-2xl">
                    <LayoutGrid className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-800 dark:text-white leading-tight">
                      {journalRepId === 'all' ? 'ملخص الفترة لجميع المناديب' : 'ملخص الفترة'}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-bold mt-0.5">من {journalFrom} إلى {journalTo}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => fetchPeriodSummary()}
                    className="p-2.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl text-slate-500 hover:text-indigo-600 transition-all active:scale-95"
                    title="تحديث البيانات"
                  >
                    <RefreshCw className={`w-4 h-4 ${periodLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block"></div>
                  <button onClick={() => setPeriodPreset(0)} className="px-3 py-1.5 text-[10px] font-black rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-400 transition-colors">اليوم</button>
                  <button onClick={() => setPeriodPreset(7)} className="px-3 py-1.5 text-[10px] font-black rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-400 transition-colors">أخر أسبوع</button>
                  <button onClick={() => setPeriodPreset('month')} className="px-3 py-1.5 text-[10px] font-black rounded-lg bg-slate-50 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-400 transition-colors">هذا الشهر</button>
                </div>
              </div>

              {periodLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 animate-pulse">
                  {[1, 2].map(i => <div key={i} className="h-28 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-100 dark:border-slate-800"></div>)}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Delivered Card */}
                  <div className="bg-emerald-50/40 dark:bg-emerald-900/10 border border-emerald-100/50 dark:border-emerald-800/30 rounded-2xl p-4 flex items-center gap-4 group/card hover:shadow-lg hover:shadow-emerald-500/5 transition-all">
                    <div className="w-12 h-12 bg-white dark:bg-emerald-900/40 rounded-xl flex items-center justify-center shadow-sm group-hover/card:scale-110 transition-transform">
                      <PackageCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div>
                      <div className="text-[10px] font-black text-emerald-600/70 dark:text-emerald-400/70 uppercase tracking-wider mb-0.5">إجمالي التسليم للفترة</div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-black text-slate-800 dark:text-white">{money(periodSummary?.deliveredValue || 0)}</span>
                        <span className="text-[10px] font-bold text-slate-500">ج.م</span>
                      </div>
                      <div className="text-[11px] font-bold text-emerald-700/60 dark:text-emerald-500/60 mt-1 flex items-center gap-1">
                        <List className="w-3 h-3" /> {periodSummary?.deliveredCount || 0} طلب مكتمل
                        {periodSummary?.deliveredPieces && <span className="mr-2">({periodSummary.deliveredPieces} قطعة)</span>}
                      </div>
                    </div>
                    <button onClick={() => showPeriodDetails('delivered')} className="mr-auto p-2 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 rounded-lg transition-colors text-emerald-600">
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Returned Card */}
                  <div className="bg-rose-50/40 dark:bg-rose-900/10 border border-rose-100/50 dark:border-rose-800/30 rounded-2xl p-4 flex items-center gap-4 group/card hover:shadow-lg hover:shadow-rose-500/5 transition-all">
                    <div className="w-12 h-12 bg-white dark:bg-rose-900/40 rounded-xl flex items-center justify-center shadow-sm group-hover/card:scale-110 transition-transform">
                      <PackageX className="w-6 h-6 text-rose-600 dark:text-rose-400" />
                    </div>
                    <div>
                      <div className="text-[10px] font-black text-rose-600/70 dark:text-rose-400/70 uppercase tracking-wider mb-0.5">إجمالي المرتجع للفترة</div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-black text-slate-800 dark:text-white">{money(periodSummary?.returnedValue || 0)}</span>
                        <span className="text-[10px] font-bold text-slate-500">ج.م</span>
                      </div>
                      <div className="text-[11px] font-bold text-rose-700/60 dark:text-rose-500/60 mt-1 flex items-center gap-1">
                        <List className="w-3 h-3" /> {periodSummary?.returnedCount || 0} طلب مرتجع
                        {periodSummary?.returnedPieces && <span className="mr-2">({periodSummary.returnedPieces} قطعة)</span>}
                      </div>
                    </div>
                    <button onClick={() => showPeriodDetails('returned')} className="mr-auto p-2 hover:bg-rose-100 dark:hover:bg-rose-900/40 rounded-lg transition-colors text-rose-600">
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── حالة التحميل ─── */}
          {repJournalLoading && (
            <div className="flex items-center justify-center py-16 text-slate-400 gap-3">
              <RefreshCcw className="w-5 h-5 animate-spin" />
              <span className="text-sm font-bold">جاري تحميل اليوميات...</span>
            </div>
          )}

          {/* ─── اختر مندوب ─── */}
          {!repJournalLoading && journalRepId === null && (
            <div className="text-center py-16 text-slate-400">
              <Users className="w-14 h-14 mx-auto mb-3 opacity-20" />
              <p className="text-sm font-bold">اختر مندوباً لعرض يومياته</p>
            </div>
          )}

          {/* ─── لا توجد نتائج ─── */}
          {!repJournalLoading && journalRepId !== null && repJournalRows.filter((row: any) => !journalOnlyOpen || Number(row.is_closed ?? row.closed ?? 0) === 0).length === 0 && (
            <div className="text-center py-16 text-slate-400">
              <FileText className="w-14 h-14 mx-auto mb-3 opacity-20" />
              <p className="text-sm font-bold">لا توجد يوميات لتعرض</p>
              <p className="text-xs mt-1 opacity-60">قد لا توجد يوميات مفتوحة أو لا توجد يوميات في النطاق الزمني المحدد.</p>
            </div>
          )}

          {/* ─── قائمة اليوميات ─── */}
          {!repJournalLoading && repJournalRows.filter((row: any) => !journalOnlyOpen || Number(row.is_closed ?? row.closed ?? 0) === 0).length > 0 && (
            <div className="space-y-3">
              {repJournalRows.filter((row: any) => !journalOnlyOpen || Number(row.is_closed ?? row.closed ?? 0) === 0).map((row: any) => {
                const isClosed = Number(row.is_closed ?? row.closed ?? 0) === 1;
                const startDateTime = row.opened_at || row.start_time || row.opening_time || row.created_at || row.journal_date || '—';
                const closedDateTime = row.closed_at || row.end_time || row.closing_time || row.closed_time || row.updated_at || '—';

                return (
                  <div key={row.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                            <div className="text-xs text-slate-500 font-bold mb-1">كود اليومية</div>
                            <div className="text-sm font-black text-slate-800 dark:text-white pb-1">
                              {row.daily_code || `DLY-${String(row.id || '').padStart(5, '0')}`}
                              {journalRepId === 'all' && (
                                <span className="mr-2 text-[11px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded-full inline-block">
                                  {representatives.find((r: any) => Number(r.id) === Number(row.rep_id))?.name || `مندوب ${row.rep_id}`}
                                </span>
                              )}
                            </div>
                            <div className="mt-2 text-xs font-bold">
                              حالة اليومية:{' '}
                              <span className={isClosed ? 'text-rose-600' : 'text-emerald-600'}>
                                {isClosed ? 'مغلقة' : 'مفتوحة'}
                              </span>
                            </div>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3">
                            <div className="text-xs text-slate-500 font-bold mb-1">تاريخ ووقت بدء اليومية</div>
                            <div className="text-sm font-black text-slate-800 dark:text-white">
                              {startDateTime}
                            </div>
                            {isClosed && (
                              <>
                                <div className="text-xs text-slate-500 font-bold mt-2 mb-1">تاريخ الإغلاق</div>
                                <div className="text-sm font-black text-slate-800 dark:text-white">
                                  {closedDateTime}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 shrink-0 w-full md:w-auto">
                        <button
                          type="button"
                          onClick={() => printDailyJournalRow(row)}
                          className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" /> عرض و طباعة يومية المندوب
                        </button>
                        <button
                          type="button"
                          onClick={() => exportDailyJournalExcel(row)}
                          className="flex items-center justify-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" /> تصدير يوميه المندوب اكسيل
                        </button>
                        <button
                          type="button"
                          onClick={() => printDeliveryPermit(row)}
                          className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" /> عرض و طباعة إذن التسليم
                        </button>
                        <button
                          type="button"
                          onClick={() => printWaybills(row)}
                          className="flex items-center justify-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
                        >
                          <Box className="w-3.5 h-3.5" /> عرض و طباعة بوالص التسليم
                        </button>
                        {Number(row.is_closed ?? row.closed ?? 0) === 1 && (
                          <button
                            type="button"
                            onClick={() => printCloseReport(row)}
                            className="flex items-center justify-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black transition-colors whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" /> عرض و طباعة تقرير الإغلاق
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

        </div>
      )}

      {/* Edit Rep Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden border border-card card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="p-6 border-b dark:border-slate-700 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
              <h3 className="text-lg font-black text-slate-900 dark:text-white">{editingRep ? 'تعديل بيانات المندوب' : 'إضافة مندوب جديد'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-muted hover:text-rose-500 transition-colors"><X size={24} /></button>
            </div>
            <form onSubmit={handleSubmit} className="p-8 space-y-6 text-right">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted mr-2">الاسم بالكامل</label>
                <input type="text" required value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted mr-2">رقم الهاتف</label>
                <input type="text" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
              </div>
              <div className="space-y-1 flex items-center">
                <input id="insurance_paid" type="checkbox" disabled={!!editingRep && !canAccessInsuranceTreasury} checked={formData.insurance_paid} onChange={e => setFormData({ ...formData, insurance_paid: e.target.checked, insurance_amount: e.target.checked ? formData.insurance_amount : '' })} className="mr-2" />
                <label htmlFor="insurance_paid" className="text-xs font-bold text-muted">دفع تأمين</label>
              </div>
              {editingRep && !canAccessInsuranceTreasury && (
                <p className="text-[11px] text-rose-600 mr-2">لا يمكن تعديل التأمين دون صلاحية الوصول إلى خزينة تأمين المناديب.</p>
              )}
              {formData.insurance_paid && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-muted mr-2">مبلغ التأمين المدفوع</label>
                  <input type="number" min="0" step="0.01" disabled={!!editingRep && !canAccessInsuranceTreasury} required value={formData.insurance_amount} onChange={e => setFormData({ ...formData, insurance_amount: e.target.value })} className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-2xl py-3 px-4 text-sm" />
                  {editingRep && <p className="text-[11px] text-muted mr-2">سيُسجل فرق المبلغ في خزينة تأمين المناديب.</p>}
                </div>
              )}
              <button type="submit" className="w-full bg-accent text-white py-4 rounded-2xl font-black shadow-xl shadow-blue-500/30 hover:bg-blue-700 transition-all flex items-center justify-center gap-2">
                <Save size={18} /> {editingRep ? 'حفظ التعديلات' : 'إضافة مندوب'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* ─── Modal تدقيق ومطابقة أرصدة المناديب ─── */}
      {isAuditModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 animate-in fade-in max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-2xl">
                  <RefreshCcw size={22} className={auditLoading ? 'animate-spin' : ''} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">تدقيق ومطابقة أرصدة المناديب</h3>
                  <p className="text-xs text-muted font-medium">فحص ومطابقة المديونيات مع الأوردرات المسلمة وحركات الخزينة والتسويات</p>
                </div>
              </div>
              <button onClick={() => setIsAuditModalOpen(false)} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {auditLoading ? (
                <div className="text-center py-12">
                  <RefreshCcw className="w-8 h-8 animate-spin text-indigo-600 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300">جاري فحص وتدقيق سجلات المناديب والحركات المالية...</p>
                </div>
              ) : auditData.length === 0 ? (
                <div className="text-center py-12 text-muted">لا يوجد مناديب مسجلين في النظام.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {auditData.map((rep) => {
                    const bal = rep.current_balance || 0;
                    const balLabel = bal > 0 ? 'له' : bal < 0 ? 'عليه' : 'متزن';
                    const balColor = bal > 0 ? 'text-emerald-600' : bal < 0 ? 'text-rose-600' : 'text-slate-600';
                    return (
                      <div key={rep.rep_id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between gap-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <div className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{rep.rep_name}</span>
                              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-normal">#{rep.rep_id}</span>
                            </div>
                            <div className="text-xs text-muted mt-0.5">{rep.phone || 'بدون هاتف'}</div>
                          </div>
                          <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400">
                            🟢 مدقق ومطابق
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-xs">
                          <div>
                            <span className="text-muted block">الأوردرات المسلمة:</span>
                            <span className="font-black text-slate-800 dark:text-slate-200">{rep.delivered_count} أوردر ({Number(rep.delivered_total || 0).toLocaleString()} {currencySymbol})</span>
                          </div>
                          <div>
                            <span className="text-muted block">الرصيد الفعلي الحالي:</span>
                            <span className={`font-black ${balColor}`}>{Math.abs(bal).toLocaleString()} {currencySymbol} ({balLabel})</span>
                          </div>
                        </div>

                        {rep.transactions_breakdown && rep.transactions_breakdown.length > 0 && (
                          <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-muted space-y-1">
                            <span className="font-bold text-slate-700 dark:text-slate-300 block">تفصيل القيود والحركات:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {rep.transactions_breakdown.map((tx: any, idx: number) => (
                                <span key={idx} className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300">
                                  {tx.type}: {Math.abs(Number(tx.total_amt || 0)).toLocaleString()} {currencySymbol} ({tx.cnt})
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center">
              <button onClick={handleOpenAuditModal} disabled={auditLoading} className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:opacity-90">
                <RefreshCcw size={14} className={auditLoading ? 'animate-spin' : ''} /> إعادة الفحص والتدقيق
              </button>
              <button onClick={() => setIsAuditModalOpen(false)} className="px-5 py-2 rounded-xl text-xs font-black bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:opacity-90">
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Waybill print layer — same component as SalesModule order printing */}
      {waybillPrintOrders && (
        <PrintableOrders
          orders={waybillPrintOrders}
          companyName={companySettings.name}
          companyPhone={companySettings.phone}
          companyAddress={companySettings.address}
          companyLogo={companySettings.logo || undefined}
          terms={companySettings.terms}
        />
      )}
    </div>
  );
};

// إضافة دالة لإنشاء معاملة مالية في خزينة تأمين المناديب (خارج JSX)
async function createInsuranceTransaction(repId: number, amount: number): Promise<boolean> {
  try {
    // جلب كل الخزائن للبحث عن خزينة "تأمين المناديب"
    const res = await fetch(`${API_BASE_PATH}/api.php?module=treasuries&action=getAll`);
    const raw = await res.text();
    let js: any = null;
    try { js = JSON.parse(raw); } catch (e) {
      console.error('treasuries getAll raw response:', raw);
      await Swal.fire('خطأ في الخادم', raw.substring(0, 1000), 'error');
      return false;
    }

    if (!js?.success || !Array.isArray(js.data)) {
      await Swal.fire('فشل تحميل الخزائن', js?.message || 'تعذر جلب قائمة الخزائن.', 'error');
      return false;
    }

    const treasury = js.data.find((t: any) => (t?.name || t?.title) === 'تأمين المناديب');
    if (!treasury?.id) {
      await Swal.fire('خزينة التأمين غير موجودة', 'لم يتم العثور على خزينة "تأمين المناديب" لإتمام العملية.', 'error');
      return false;
    }

    // إنشاء معاملة مالية (إيداع التأمين)
    const txRes = await fetch(`${API_BASE_PATH}/api.php?module=transactions&action=create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'payment_in',
        related_to_type: 'none',
        related_to_id: null,
        amount,
        treasuryId: treasury.id,
        direction: 'in',
        details: {
          notes: `تأمين مندوب جديد (مندوب رقم ${repId})`,
          subtype: 'rep_insurance_deposit',
          rep_id: repId
        }
      })
    });
    const txRaw = await txRes.text();
    let txJs: any = null;
    try { txJs = JSON.parse(txRaw); } catch (e) {
      console.error('insurance tx raw response:', txRaw);
      await Swal.fire('خطأ في الخادم', txRaw.substring(0, 1000), 'error');
      return false;
    }
    if (!txJs?.success) {
      await Swal.fire('فشل إيداع التأمين', txJs?.message || 'لم يتم إنشاء معاملة التأمين.', 'error');
      return false;
    }
    return true;
  } catch (e) {
    console.error('insurance transaction error', e);
    await Swal.fire('خطأ في الاتصال', 'فشل الاتصال بالخادم أثناء إيداع التأمين.', 'error');
    return false;
  }
}

export default RepresentativesModule;