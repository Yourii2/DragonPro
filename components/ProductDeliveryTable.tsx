import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { API_BASE_PATH } from '../services/apiConfig';

interface ProductRow {
  product_id:       number;
  product_name:     string;
  total_qty:        number;
  delivered_qty:    number;
  delivered_amount: number;
  returned_qty:     number;
  returned_amount:  number;
}

const ProductDeliveryTable: React.FC<{ startDate: string; endDate: string }> = ({ startDate, endDate }) => {
  const [rows, setRows]       = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<string>('delivered_qty');
  const [sortAsc, setSortAsc] = useState(false);
  const currency = localStorage.getItem('Dragon_currency') || 'ج.م';

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const url = `${API_BASE_PATH}/api.php?module=reports&action=product_delivery&start_date=${startDate}&end_date=${endDate}`;
        const res  = await fetch(url, { credentials: 'include' });
        const text = await res.text();

        if (!text || !text.trim()) {
          setRows([]);
          return;
        }

        let data: any;
        try {
          data = JSON.parse(text);
        } catch {
          setError('استجابة الخادم غير صالحة. تأكد من إعداد الخادم.');
          setRows([]);
          return;
        }

        if (data && data.success && Array.isArray(data.data)) {
          setRows(data.data as ProductRow[]);
        } else {
          setRows([]);
          if (data && data.message) setError(data.message);
        }
      } catch (e) {
        setError('فشل الاتصال بالخادم. تأكد من تشغيل الخادم.');
        setRows([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [startDate, endDate]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const sortedRows = [...rows].sort((a, b) => {
    if (sortKey === 'product_name') {
      const aVal = (a.product_name || '').localeCompare(b.product_name || '', 'ar');
      return sortAsc ? aVal : -aVal;
    }
    if (sortKey === 'delivery_rate') {
      const aVal = a.total_qty > 0 ? a.delivered_qty / a.total_qty : 0;
      const bVal = b.total_qty > 0 ? b.delivered_qty / b.total_qty : 0;
      return sortAsc ? aVal - bVal : bVal - aVal;
    }
    if (sortKey === 'return_rate') {
      const aVal = a.total_qty > 0 ? a.returned_qty / a.total_qty : 0;
      const bVal = b.total_qty > 0 ? b.returned_qty / b.total_qty : 0;
      return sortAsc ? aVal - bVal : bVal - aVal;
    }
    const aVal = Number((a as any)[sortKey] || 0);
    const bVal = Number((b as any)[sortKey] || 0);
    return sortAsc ? aVal - bVal : bVal - aVal;
  });

  // Totals
  const rawTotals = rows.reduce(
    (acc, r) => ({
      total_qty:        acc.total_qty        + r.total_qty,
      delivered_qty:    acc.delivered_qty    + r.delivered_qty,
      delivered_amount: acc.delivered_amount + r.delivered_amount,
      returned_qty:     acc.returned_qty     + r.returned_qty,
      returned_amount:  acc.returned_amount  + r.returned_amount,
    }),
    { total_qty: 0, delivered_qty: 0, delivered_amount: 0, returned_qty: 0, returned_amount: 0 }
  );
  const totals = {
    total_qty:        Math.round(rawTotals.total_qty * 100) / 100,
    delivered_qty:    Math.round(rawTotals.delivered_qty * 100) / 100,
    delivered_amount: Math.round(rawTotals.delivered_amount * 100) / 100,
    returned_qty:     Math.round(rawTotals.returned_qty * 100) / 100,
    returned_amount:  Math.round(rawTotals.returned_amount * 100) / 100,
  };

  const formatPct = (num: number, den: number) => {
    if (den <= 0) return '0%';
    const pctVal = (num / den) * 100;
    return `${Number(pctVal.toFixed(2))}%`;
  };

  const SortHeader: React.FC<{ col: string; label: string; align?: 'center' | 'right' | 'left'; colorClass?: string }> = ({ col, label, align = 'center', colorClass = '' }) => (
    <th
      onClick={() => handleSort(col)}
      className={`px-4 py-3 font-semibold text-${align} cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors select-none group ${colorClass}`}
      title="اضغط للفرز تصاعدي / تنازلي"
    >
      <div className={`flex items-center gap-1 ${align === 'center' ? 'justify-center' : align === 'right' ? 'justify-start' : 'justify-end'}`}>
        <span>{label}</span>
        <span className="text-xs text-slate-400 group-hover:text-blue-600 transition-colors">
          {sortKey === col ? (sortAsc ? '▲' : '▼') : '↕'}
        </span>
      </div>
    </th>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-400 gap-3">
        <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
        جارٍ تحميل تقرير المنتجات...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-700 dark:text-rose-400 text-sm text-right">
        <strong>خطأ:</strong> {error}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="py-12 text-center text-slate-400 text-sm">
        لا توجد منتجات مُسلَّمة أو مرتجعة في اليوميات المغلقة في الفترة من <strong>{startDate}</strong> إلى <strong>{endDate}</strong>.
      </div>
    );
  }

  const exportCSV = () => {
    if (!rows.length) return;
    const headers = ['المنتج', 'قطع كلية', 'قطع مسلمة', `مبيعات (${currency})`, 'نسبة التسليم', 'قطع مرتجعة', `مرتجعات (${currency})`, 'نسبة الارتجاع'];
    const dataRows = sortedRows.map(r => [
      r.product_name || '',
      r.total_qty || 0,
      r.delivered_qty || 0,
      r.delivered_amount || 0,
      formatPct(r.delivered_qty, r.total_qty),
      r.returned_qty || 0,
      r.returned_amount || 0,
      formatPct(r.returned_qty, r.total_qty)
    ]);
    const csv = [headers.join(','), ...dataRows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `product_delivery_${startDate}_to_${endDate}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          onClick={exportCSV}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95"
          title="تصدير بيانات المنتجات إلى ملف Excel"
        >
          <Download size={14} /> تصدير Excel
        </button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
      <table className="w-full text-sm text-right">
        <thead className="bg-slate-50 dark:bg-slate-900/40 text-slate-600 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3 font-semibold text-center w-12">#</th>
            <SortHeader col="product_name" label="المنتج" align="right" />
            <SortHeader col="total_qty" label="قطع كلية" align="center" />
            <SortHeader col="delivered_qty" label="مسلَّمة (قطعة)" align="center" colorClass="text-emerald-700 dark:text-emerald-400" />
            <SortHeader col="delivered_amount" label={`مبيعات (${currency})`} align="center" colorClass="text-emerald-700 dark:text-emerald-400" />
            <SortHeader col="delivery_rate" label="نسبة التسليم" align="center" />
            <SortHeader col="returned_qty" label="مرتجعة (قطعة)" align="center" colorClass="text-rose-600 dark:text-rose-400" />
            <SortHeader col="returned_amount" label={`مرتجعات (${currency})`} align="center" colorClass="text-rose-600 dark:text-rose-400" />
            <SortHeader col="return_rate" label="نسبة الإرجاع" align="center" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
          {sortedRows.map((r, idx) => {
            const deliveryRate = formatPct(r.delivered_qty, r.total_qty);
            const returnRate   = formatPct(r.returned_qty,  r.total_qty);
            const deliveryNum  = r.total_qty > 0 ? Math.round((r.delivered_qty / r.total_qty) * 100) : 0;
            return (
              <tr key={r.product_id || idx} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                <td className="px-4 py-3 text-slate-400 text-xs text-center">{idx + 1}</td>
                <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-100">{r.product_name}</td>
                <td className="px-4 py-3 text-center font-bold text-slate-800 dark:text-slate-100">{r.total_qty.toLocaleString()}</td>
                <td className="px-4 py-3 text-center">
                  <span className="bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-full text-xs font-bold">
                    {r.delivered_qty.toLocaleString()}
                  </span>
                </td>
                <td className="px-4 py-3 text-center font-black text-emerald-700 dark:text-emerald-400">
                  {r.delivered_amount.toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${deliveryNum}%` }} />
                    </div>
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 w-14 flex-shrink-0 text-left">
                      {deliveryRate}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-center">
                  {r.returned_qty > 0 ? (
                    <span className="bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 px-2.5 py-0.5 rounded-full text-xs font-bold">
                      {r.returned_qty.toLocaleString()}
                    </span>
                  ) : (
                    <span className="text-slate-400 text-xs">0</span>
                  )}
                </td>
                <td className="px-4 py-3 text-center font-bold text-rose-600 dark:text-rose-400">
                  {r.returned_amount > 0 ? r.returned_amount.toLocaleString() : '0'}
                </td>
                <td className="px-4 py-3 text-center text-xs font-bold text-rose-600 dark:text-rose-400">
                  {returnRate}
                </td>
              </tr>
            );
          })}
        </tbody>
        {/* Totals row */}
        <tfoot>
          <tr className="bg-slate-100 dark:bg-slate-700/60 font-black text-slate-800 dark:text-slate-100 border-t-2 border-slate-300 dark:border-slate-600">
            <td className="px-4 py-3 text-center" colSpan={2}>الإجمالي</td>
            <td className="px-4 py-3 text-center">{totals.total_qty.toLocaleString()}</td>
            <td className="px-4 py-3 text-center text-emerald-700 dark:text-emerald-400">{totals.delivered_qty.toLocaleString()}</td>
            <td className="px-4 py-3 text-center text-emerald-700 dark:text-emerald-400">{totals.delivered_amount.toLocaleString()}</td>
            <td className="px-4 py-3 text-center text-emerald-700 dark:text-emerald-400">{formatPct(totals.delivered_qty, totals.total_qty)}</td>
            <td className="px-4 py-3 text-center text-rose-600 dark:text-rose-400">{totals.returned_qty.toLocaleString()}</td>
            <td className="px-4 py-3 text-center text-rose-600 dark:text-rose-400">{totals.returned_amount.toLocaleString()}</td>
            <td className="px-4 py-3 text-center text-rose-600 dark:text-rose-400">{formatPct(totals.returned_qty, totals.total_qty)}</td>
          </tr>
        </tfoot>
      </table>
      </div>
    </div>
  );
};

export default ProductDeliveryTable;
