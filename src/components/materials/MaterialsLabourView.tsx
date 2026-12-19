import React, { useState } from 'react';
import {
  Package,
  AlertTriangle,
  ShoppingCart,
  Users,
  CalendarCheck,
  IndianRupee,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { formatDate, formatINR, todayISO } from '../../lib/format';
import { Card, StatusBadge } from '../ui/CommonUI';

type MatLabTab = 'materials' | 'requests' | 'attendance' | 'wages';

export const MaterialsLabourView: React.FC<{ initialSubTab?: string; initialProjectId?: string }> = ({
  initialSubTab,
  initialProjectId,
}) => {
  const {
    state,
    currentUser,
    language,
    visibleProjects,
    addMaterial,
    recordStockMovement,
    addMaterialRequest,
    updateMaterialRequestStatus,
    createPurchaseOrder,
    approvePurchaseOrder,
    addLabourer,
    markLabourAttendance,
    recordLabourPayment,
  } = useCRM();

  const [tab, setTab] = useState<MatLabTab>(
    initialSubTab === 'attendance'
      ? 'attendance'
      : initialSubTab === 'requests'
      ? 'requests'
      : currentUser.role === 'supervisor'
      ? 'attendance'
      : 'materials'
  );

  // Stock Movement Form
  const [stkMatId, setStkMatId] = useState(state.materials[0]?.id || '');
  const [stkProjId, setStkProjId] = useState(visibleProjects[0]?.id || '');
  const [stkType, setStkType] = useState<'received' | 'issued' | 'consumed'>('issued');
  const [stkQty, setStkQty] = useState('');
  const [stkNotes, setStkNotes] = useState('');

  // New Material Form
  const [newMatName, setNewMatName] = useState('');
  const [newMatUnit, setNewMatUnit] = useState('Bags');
  const [newMatReorder, setNewMatReorder] = useState('50');
  const [newMatStock, setNewMatStock] = useState('100');

  // Material Request Form
  const [reqProjId, setReqProjId] = useState(visibleProjects[0]?.id || '');
  const [reqMatId, setReqMatId] = useState(state.materials[0]?.id || '');
  const [reqQty, setReqQty] = useState('');
  const [reqUrgency, setReqUrgency] = useState<'Normal' | 'Urgent'>('Normal');

  // PO Form
  const [poMatId, setPoMatId] = useState(state.materials[0]?.id || '');
  const [poVendor, setPoVendor] = useState('');
  const [poQty, setPoQty] = useState('');
  const [poPrice, setPoPrice] = useState('');

  // Labour Attendance State
  const [attDate, setAttDate] = useState(todayISO());
  const [attProjId, setAttProjId] = useState(initialProjectId || visibleProjects[0]?.id || '');

  // New Worker Form
  const [labName, setLabName] = useState('');
  const [labPhone, setLabPhone] = useState('');
  const [labTrade, setLabTrade] = useState('Mason');
  const [labWage, setLabWage] = useState('1000');

  // Labour Payment Form
  const [lpayWorkerId, setLpayWorkerId] = useState(state.labourers[0]?.id || '');
  const [lpayType, setLpayType] = useState<'advance' | 'salary'>('salary');
  const [lpayAmt, setLpayAmt] = useState('');

  const lowStockCount = state.materials.filter((m) => m.current_stock <= m.reorder_level).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#102A43]">Materials & Labour</h1>
          <p className="text-sm text-slate-600">
            Stock lifecycle, material requests, purchase orders, daily attendance & wages
          </p>
        </div>
        {lowStockCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold">
            <AlertTriangle className="w-4 h-4" />
            {lowStockCount} Material Shortage Alerts
          </div>
        )}
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'materials', label: 'Stock & Inventory', icon: Package },
          { id: 'requests', label: 'Requests & Purchase Orders', icon: ShoppingCart },
          { id: 'attendance', label: 'Daily Attendance', icon: CalendarCheck },
          { id: 'wages', label: 'Workers, Advances & Wages', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as MatLabTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border ${
                active
                  ? 'bg-[#269DA5] text-white border-[#269DA5]'
                  : 'hbt-glass-inner text-[#102A43] hover:bg-white/85'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: MATERIALS INVENTORY */}
      {tab === 'materials' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Record Stock Movement (Received / Issued / Consumed)">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!stkMatId || !stkQty) return;
                  await recordStockMovement({
                    material_id: stkMatId,
                    project_id: stkProjId || undefined,
                    movement_type: stkType,
                    quantity: Number(stkQty),
                    reference_code: stkType.toUpperCase(),
                    notes: stkNotes || `${stkType} entry`,
                    recorded_by: currentUser.full_name,
                  });
                  setStkQty('');
                  setStkNotes('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <select
                  value={stkMatId}
                  onChange={(e) => setStkMatId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {state.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.current_stock} {m.unit})
                    </option>
                  ))}
                </select>
                <select
                  value={stkType}
                  onChange={(e) => setStkType(e.target.value as 'received' | 'issued' | 'consumed')}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
                >
                  <option value="received">Received (+ Stock)</option>
                  <option value="issued">Issued to Site (- Stock)</option>
                  <option value="consumed">Consumed (- Stock)</option>
                </select>
                <select
                  value={stkProjId}
                  onChange={(e) => setStkProjId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {visibleProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min={0.1}
                  step="any"
                  placeholder="Quantity"
                  value={stkQty}
                  onChange={(e) => setStkQty(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Note / Challan No"
                  value={stkNotes}
                  onChange={(e) => setStkNotes(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm sm:col-span-2"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
                >
                  Update Closing Stock
                </button>
              </form>
            </Card>

            <Card title="Add New Material Item">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newMatName.trim()) return;
                  await addMaterial({
                    name: newMatName.trim(),
                    name_ta: newMatName.trim(),
                    category: 'Construction',
                    unit: newMatUnit,
                    reorder_level: Number(newMatReorder || 10),
                    opening_stock: Number(newMatStock || 0),
                    current_stock: Number(newMatStock || 0),
                    unit_price: 0,
                  });
                  setNewMatName('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input
                  required
                  type="text"
                  placeholder="Material name (e.g. River Sand)"
                  value={newMatName}
                  onChange={(e) => setNewMatName(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm sm:col-span-2"
                />
                <select
                  value={newMatUnit}
                  onChange={(e) => setNewMatUnit(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="Bags">Bags</option>
                  <option value="Tons">Tons</option>
                  <option value="Units">Units</option>
                  <option value="Nos">Nos</option>
                  <option value="Litres">Litres</option>
                </select>
                <input
                  type="number"
                  placeholder="Opening Stock"
                  value={newMatStock}
                  onChange={(e) => setNewMatStock(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <input
                  type="number"
                  placeholder="Reorder Alert Level"
                  value={newMatReorder}
                  onChange={(e) => setNewMatReorder(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#102A43] text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Add Material
                </button>
              </form>
            </Card>
          </div>

          <Card title="Live Material Closing Stock & Shortages">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F5F7F9] border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-3">Code</th>
                    <th className="px-3 py-3">Material</th>
                    <th className="px-3 py-3 text-right">Opening</th>
                    <th className="px-3 py-3 text-right">Closing Stock</th>
                    <th className="px-3 py-3 text-right">Reorder Level</th>
                    <th className="px-3 py-3">Stock Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.materials.map((m) => {
                    const isLow = m.current_stock <= m.reorder_level;
                    return (
                      <tr key={m.id} className={isLow ? 'bg-red-50/40' : ''}>
                        <td className="px-3 py-3 font-mono text-xs">{m.material_code}</td>
                        <td className="px-3 py-3 font-semibold text-[#102A43]">
                          {language === 'ta' && m.name_ta ? m.name_ta : m.name}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {m.opening_stock} {m.unit}
                        </td>
                        <td className="px-3 py-3 text-right font-bold">
                          {m.current_stock} {m.unit}
                        </td>
                        <td className="px-3 py-3 text-right text-slate-500">
                          {m.reorder_level} {m.unit}
                        </td>
                        <td className="px-3 py-3">
                          {isLow ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
                              Low Stock Shortage
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#E6F6F7] text-[#146C73]">
                              Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: REQUESTS & PURCHASE ORDERS */}
      {tab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card title="New Site Material Request">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!reqProjId || !reqMatId || !reqQty) return;
                  await addMaterialRequest({
                    project_id: reqProjId,
                    material_id: reqMatId,
                    quantity: Number(reqQty),
                    urgency: reqUrgency,
                    needed_by: todayISO(),
                    status: 'Pending',
                    requested_by: currentUser.full_name,
                  });
                  setReqQty('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <select
                  value={reqProjId}
                  onChange={(e) => setReqProjId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {visibleProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={reqMatId}
                  onChange={(e) => setReqMatId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {state.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.unit})
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="Quantity needed"
                  value={reqQty}
                  onChange={(e) => setReqQty(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <select
                  value={reqUrgency}
                  onChange={(e) => setReqUrgency(e.target.value as 'Normal' | 'Urgent')}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="Normal">Normal Priority</option>
                  <option value="Urgent">Urgent Need</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold"
                >
                  Submit Material Request
                </button>
              </form>
            </Card>

            <Card title="Material Requests">
              <div className="space-y-3">
                {state.materialRequests.map((r) => {
                  const mat = state.materials.find((m) => m.id === r.material_id);
                  const proj = state.projects.find((p) => p.id === r.project_id);
                  return (
                    <div key={r.id} className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold">{r.request_code}</span>
                          <StatusBadge status={r.status} language={language} />
                        </div>
                        <div className="font-semibold text-sm mt-0.5">
                          {mat?.name} — {r.quantity} {mat?.unit}
                        </div>
                        <div className="text-xs text-slate-500">
                          {proj?.name} • By {r.requested_by}
                        </div>
                      </div>
                      {r.status === 'Pending' && ['management', 'store_manager', 'project_manager'].includes(currentUser.role) && (
                        <button
                          type="button"
                          onClick={() => updateMaterialRequestStatus(r.id, 'Approved')}
                          className="px-3 py-1.5 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="Create Purchase Order (PO)">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!poMatId || !poVendor || !poQty) return;
                  const q = Number(poQty);
                  const p = Number(poPrice || 0);
                  await createPurchaseOrder({
                    material_id: poMatId,
                    vendor_name: poVendor,
                    quantity: q,
                    unit_price: p,
                    total_amount: q * p,
                    expected_date: todayISO(),
                    status: 'Pending',
                  });
                  setPoVendor('');
                  setPoQty('');
                  setPoPrice('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <select
                  value={poMatId}
                  onChange={(e) => setPoMatId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  {state.materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="text"
                  placeholder="Supplier / Vendor name"
                  value={poVendor}
                  onChange={(e) => setPoVendor(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  type="number"
                  placeholder="Quantity"
                  value={poQty}
                  onChange={(e) => setPoQty(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <input
                  required
                  type="number"
                  placeholder="Unit Price (₹)"
                  value={poPrice}
                  onChange={(e) => setPoPrice(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2.5 rounded-xl bg-[#102A43] text-white text-sm font-semibold"
                >
                  Issue Purchase Order
                </button>
              </form>
            </Card>

            <Card title="Purchase Orders">
              <div className="space-y-3">
                {state.purchaseOrders.map((po) => {
                  const mat = state.materials.find((m) => m.id === po.material_id);
                  return (
                    <div key={po.id} className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap justify-between items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold">{po.po_code}</span>
                          <StatusBadge status={po.status} language={language} />
                        </div>
                        <div className="font-semibold text-sm mt-0.5">
                          {po.vendor_name} — {mat?.name} ({po.quantity} {mat?.unit})
                        </div>
                        <div className="text-xs text-slate-500">Total: {formatINR(po.total_amount)}</div>
                      </div>
                      <div className="flex gap-2">
                        {po.status === 'Pending' && currentUser.role === 'management' && (
                          <button
                            type="button"
                            onClick={() => approvePurchaseOrder(po.id)}
                            className="px-3 py-1.5 rounded-lg bg-[#269DA5] text-white text-xs font-semibold"
                          >
                            Approve PO
                          </button>
                        )}
                        {po.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              recordStockMovement({
                                material_id: po.material_id,
                                project_id: po.project_id,
                                movement_type: 'received',
                                quantity: po.quantity,
                                reference_code: po.po_code,
                                notes: `Received from ${po.vendor_name}`,
                                recorded_by: currentUser.full_name,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#269DA5] text-[#269DA5] text-xs font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receive into Stock
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: LABOUR ATTENDANCE */}
      {tab === 'attendance' && (
        <Card
          title="Daily Labour Attendance"
          subtitle="One-tap Present / Half-Day / Absent marking — automatically calculates daily wages"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
            <div>
              <label className="block text-xs font-bold mb-1">Site / Project</label>
              <select
                value={attProjId}
                onChange={(e) => setAttProjId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
              >
                {visibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Attendance Date</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {state.labourers.map((worker) => {
              const rec = state.labourAttendance.find(
                (a) => a.labourer_id === worker.id && a.attendance_date === attDate
              );
              return (
                <div
                  key={worker.id}
                  className="p-3.5 rounded-xl hbt-glass-inner flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm text-[#102A43]">
                      {worker.name} <span className="text-xs font-mono text-slate-500">({worker.labour_code})</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {worker.trade} • Daily Wage: {formatINR(worker.daily_wage)}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {(
                      [
                        { key: 'present', label: 'Present', wage: worker.daily_wage },
                        { key: 'half_day', label: 'Half Day', wage: Math.round(worker.daily_wage / 2) },
                        { key: 'absent', label: 'Absent', wage: 0 },
                      ] as const
                    ).map((opt) => {
                      const active = rec?.status === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() =>
                            markLabourAttendance({
                              labourer_id: worker.id,
                              project_id: attProjId,
                              attendance_date: attDate,
                              status: opt.key,
                              wage_earned: opt.wage,
                              recorded_by: currentUser.full_name,
                            })
                          }
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                            active
                              ? opt.key === 'absent'
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-[#269DA5] text-white border-[#269DA5]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* TAB 4: WORKERS, ADVANCES & WAGE BALANCES */}
      {tab === 'wages' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Register Worker">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!labName.trim()) return;
                  await addLabourer({
                    name: labName.trim(),
                    phone: labPhone,
                    trade: labTrade,
                    daily_wage: Number(labWage || 800),
                    assigned_project_id: visibleProjects[0]?.id,
                    is_active: true,
                  });
                  setLabName('');
                  setLabPhone('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input
                  required
                  type="text"
                  placeholder="Worker Name"
                  value={labName}
                  onChange={(e) => setLabName(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Phone"
                  value={labPhone}
                  onChange={(e) => setLabPhone(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <select
                  value={labTrade}
                  onChange={(e) => setLabTrade(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="Mason">Mason (கொத்தனார்)</option>
                  <option value="Helper">Helper (சித்தாள்)</option>
                  <option value="Bar Bender">Bar Bender</option>
                  <option value="Carpenter">Carpenter</option>
                  <option value="Electrician">Electrician</option>
                  <option value="Plumber">Plumber</option>
                  <option value="Painter">Painter</option>
                </select>
                <input
                  type="number"
                  placeholder="Daily Wage ₹"
                  value={labWage}
                  onChange={(e) => setLabWage(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button type="submit" className="sm:col-span-2 py-2.5 rounded-xl bg-[#269DA5] text-white text-sm font-semibold">
                  Register Worker
                </button>
              </form>
            </Card>

            <Card title="Record Advance / Salary Payment">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!lpayWorkerId || !lpayAmt) return;
                  await recordLabourPayment({
                    labourer_id: lpayWorkerId,
                    payment_date: todayISO(),
                    payment_type: lpayType,
                    amount: Number(lpayAmt),
                    notes: `${lpayType} payout`,
                    paid_by: currentUser.full_name,
                  });
                  setLpayAmt('');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <select
                  value={lpayWorkerId}
                  onChange={(e) => setLpayWorkerId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm sm:col-span-2"
                >
                  {state.labourers.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.labour_code} — {l.name} ({l.trade})
                    </option>
                  ))}
                </select>
                <select
                  value={lpayType}
                  onChange={(e) => setLpayType(e.target.value as 'advance' | 'salary')}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                >
                  <option value="salary">Salary Payment</option>
                  <option value="advance">Advance</option>
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  placeholder="Amount (₹)"
                  value={lpayAmt}
                  onChange={(e) => setLpayAmt(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#102A43] text-white text-sm font-semibold"
                >
                  <IndianRupee className="w-4 h-4" />
                  Record Wage Payment
                </button>
              </form>
            </Card>
          </div>

          <Card title="Worker Wage & Pending Balance Ledger">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F5F7F9] border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-3">Worker</th>
                    <th className="px-3 py-3">Trade</th>
                    <th className="px-3 py-3 text-right">Daily Rate</th>
                    <th className="px-3 py-3 text-right">Total Earned</th>
                    <th className="px-3 py-3 text-right">Paid / Advances</th>
                    <th className="px-3 py-3 text-right">Pending Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.labourers.map((l) => {
                    const earned = state.labourAttendance
                      .filter((a) => a.labourer_id === l.id)
                      .reduce((s, a) => s + a.wage_earned, 0);
                    const paid = state.labourPayments
                      .filter((p) => p.labourer_id === l.id)
                      .reduce((s, p) => s + p.amount, 0);
                    const pending = earned - paid;
                    return (
                      <tr key={l.id}>
                        <td className="px-3 py-3 font-semibold text-[#102A43]">
                          {l.name} <span className="text-xs font-mono text-slate-500">({l.labour_code})</span>
                        </td>
                        <td className="px-3 py-3">{l.trade}</td>
                        <td className="px-3 py-3 text-right">{formatINR(l.daily_wage)}</td>
                        <td className="px-3 py-3 text-right font-semibold">{formatINR(earned)}</td>
                        <td className="px-3 py-3 text-right text-slate-600">{formatINR(paid)}</td>
                        <td className={`px-3 py-3 text-right font-bold ${pending > 0 ? 'text-amber-700' : 'text-[#269DA5]'}`}>
                          {formatINR(pending)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};
