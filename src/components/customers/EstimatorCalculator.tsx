import React, { useState } from 'react';
import { Calculator, Delete, Ruler, Layers, PlusCircle, Check } from 'lucide-react';
import { formatINR } from '../../lib/format';

interface EstimatorCalculatorProps {
  currentSqft: number;
  currentFloors: number;
  onApplySqft: (sqft: number, floors?: number) => void;
  onAddCostItem: (
    section: 'structuralItems' | 'materialLabourItems' | 'additionalItems',
    name: string,
    amount: number
  ) => void;
}

/**
 * Safe arithmetic expression parser (+, -, *, /, %, parentheses) without eval.
 */
function evaluateSafeExpression(expr: string): number | null {
  const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '');
  if (!cleaned || !/^[0-9+\-*/().%]+$/.test(cleaned)) return null;

  let pos = 0;

  function peek() {
    return cleaned[pos];
  }

  function parseNumber(): number | null {
    const start = pos;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) {
      pos++;
    }
    if (pos === start) return null;
    const val = Number(cleaned.slice(start, pos));
    return Number.isFinite(val) ? val : null;
  }

  function parseFactor(): number | null {
    if (peek() === '+') {
      pos++;
      return parseFactor();
    }
    if (peek() === '-') {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (peek() === '(') {
      pos++;
      const inner = parseExpr();
      if (peek() !== ')') return null;
      pos++;
      return inner;
    }
    let val = parseNumber();
    if (val === null) return null;
    if (peek() === '%') {
      pos++;
      val = val / 100;
    }
    return val;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (peek() === '*' || peek() === '/') {
      const op = cleaned[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '*') left *= right;
      else {
        if (right === 0) return null;
        left /= right;
      }
    }
    return left;
  }

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() === '+' || peek() === '-') {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (right === null) return null;
      if (op === '+') left += right;
      else left -= right;
    }
    return left;
  }

  const result = parseExpr();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) return null;
  return Math.round(result * 100) / 100;
}

export const EstimatorCalculator: React.FC<EstimatorCalculatorProps> = ({
  currentSqft,
  currentFloors,
  onApplySqft,
  onAddCostItem,
}) => {
  const [calcTab, setCalcTab] = useState<'standard' | 'construction'>('standard');

  // Standard keypad calculator state
  const [expression, setExpression] = useState('1800×2100');
  const [result, setResult] = useState<number | null>(3780000);
  const [history, setHistory] = useState<Array<{ expr: string; res: number }>>([]);
  const [targetSection, setTargetSection] = useState<
    'structuralItems' | 'materialLabourItems' | 'additionalItems'
  >('additionalItems');
  const [itemLabel, setItemLabel] = useState('Calculated Work Item');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Construction area & materials calculator state
  const [lengthFt, setLengthFt] = useState(40);
  const [widthFt, setWidthFt] = useState(30);
  const [calcFloors, setCalcFloors] = useState(currentFloors || 1);
  const [targetBudget, setTargetBudget] = useState(3500000);

  const computedSqft = Math.max(0, Math.round(lengthFt * widthFt * calcFloors));
  const estCementBags = Math.round(currentSqft * 0.42);
  const estSteelKg = Math.round(currentSqft * 4.0);
  const estSandCft = Math.round(currentSqft * 1.8);
  const estBricks = Math.round(currentSqft * 8);
  const budgetRatePerSqft = currentSqft > 0 ? Math.round(targetBudget / currentSqft) : 0;

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2400);
  };

  const handleEquals = () => {
    const val = evaluateSafeExpression(expression);
    if (val === null) {
      setResult(null);
      showNotice('Invalid expression');
      return;
    }
    setResult(val);
    setHistory((prev) => [{ expr: expression, res: val }, ...prev].slice(0, 4));
  };

  const appendToken = (tok: string) => {
    setExpression((prev) => (prev === '0' && /[0-9]/.test(tok) ? tok : prev + tok));
  };

  const KEYPAD = [
    ['C', '(', ')', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '%', '='],
  ];

  return (
    <div className="hbt-glass-card rounded-xl overflow-hidden flex flex-col">
      {/* Navy Glass Header */}
      <div className="bg-[#102A43]/90 backdrop-blur-md text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Calculator className="w-4 h-4 text-[#269DA5]" />
          Estimator Calculator
        </div>
        <div className="flex rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setCalcTab('standard')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              calcTab === 'standard' ? 'bg-[#269DA5] text-white' : 'text-slate-200 hover:text-white'
            }`}
          >
            Calculator
          </button>
          <button
            type="button"
            onClick={() => setCalcTab('construction')}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              calcTab === 'construction' ? 'bg-[#269DA5] text-white' : 'text-slate-200 hover:text-white'
            }`}
          >
            Area &amp; Qty
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3.5">
        {calcTab === 'standard' ? (
          <>
            {/* Display Screen */}
            <div className="rounded-xl bg-[#102A43] text-white p-3.5 space-y-1 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <input
                  type="text"
                  value={expression}
                  onChange={(e) => {
                    const next = e.target.value;
                    setExpression(next);
                    const live = evaluateSafeExpression(next);
                    if (live !== null) setResult(live);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleEquals();
                    }
                  }}
                  aria-label="Calculator expression"
                  className="w-full bg-transparent text-right text-sm font-mono text-slate-300 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setExpression((p) => p.slice(0, -1))}
                  className="p-1 text-slate-300 hover:text-white shrink-0"
                  title="Backspace"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
              <div className="text-right text-2xl font-bold text-[#80DCCC] truncate">
                {result !== null ? result.toLocaleString('en-IN') : '—'}
              </div>
            </div>

            {/* Keypad */}
            <div className="grid grid-cols-4 gap-2">
              {KEYPAD.flat().map((key) => {
                const isEq = key === '=';
                const isOp = ['÷', '×', '-', '+', '%', '(', ')'].includes(key);
                const isClear = key === 'C';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      if (isClear) {
                        setExpression('');
                        setResult(null);
                      } else if (isEq) {
                        handleEquals();
                      } else {
                        appendToken(key);
                      }
                    }}
                    className={`py-2.5 rounded-xl font-bold text-sm transition-colors ${
                      isEq
                        ? 'bg-[#269DA5] hover:bg-[#1E7F86] text-white shadow-sm'
                        : isClear
                        ? 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                        : isOp
                        ? 'bg-[#E6F6F7] hover:bg-[#D2EFF1] text-[#102A43] border border-[#269DA5]/25'
                        : 'hbt-glass-inner hover:bg-white text-[#102A43]'
                    }`}
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            {/* Send Result Directly to Estimator */}
            <div className="p-3 rounded-xl hbt-glass-teal space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#102A43]">
                Use Result in Estimate
              </div>
              <button
                type="button"
                disabled={result === null || result <= 0}
                onClick={() => {
                  if (result && result > 0) {
                    onApplySqft(Math.round(result));
                    showNotice(`Applied ${Math.round(result)} sq.ft to estimator`);
                  }
                }}
                className="w-full py-2 px-3 rounded-lg bg-white/85 hover:bg-white border border-[#269DA5]/40 text-xs font-bold text-[#102A43] disabled:opacity-40"
              >
                Set Built-up Area ({result ? Math.round(result) : 0} sq.ft)
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={itemLabel}
                  onChange={(e) => setItemLabel(e.target.value)}
                  placeholder="Item name"
                  className="rounded-lg border border-slate-300 bg-white/90 px-2 py-1.5 text-xs"
                />
                <select
                  value={targetSection}
                  onChange={(e) =>
                    setTargetSection(
                      e.target.value as 'structuralItems' | 'materialLabourItems' | 'additionalItems'
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white/90 px-2 py-1.5 text-xs font-medium"
                >
                  <option value="structuralItems">Structural</option>
                  <option value="materialLabourItems">Mat &amp; Labour</option>
                  <option value="additionalItems">Additional</option>
                </select>
              </div>
              <button
                type="button"
                disabled={result === null || result <= 0}
                onClick={() => {
                  if (result && result > 0) {
                    onAddCostItem(targetSection, itemLabel || 'Calculated Cost', Math.round(result));
                    showNotice(`Added ${formatINR(Math.round(result))} item`);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] disabled:opacity-40 text-white text-xs font-bold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add {result && result > 0 ? formatINR(Math.round(result)) : '₹0'} as Cost Item
              </button>
            </div>

            {history.length > 0 && (
              <div className="space-y-1 pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Recent Calculations</div>
                {history.map((h, i) => (
                  <button
                    key={`${h.expr}-${i}`}
                    type="button"
                    onClick={() => {
                      setExpression(h.expr);
                      setResult(h.res);
                    }}
                    className="w-full flex justify-between text-xs px-2.5 py-1 rounded-lg hover:bg-white/70 text-slate-600"
                  >
                    <span className="font-mono truncate">{h.expr}</span>
                    <span className="font-bold text-[#102A43]">= {h.res.toLocaleString('en-IN')}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          /* Tab 2: Construction Area, Material & Budget Calculator */
          <div className="space-y-3.5">
            <div className="p-3 rounded-xl hbt-glass-inner space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
                <Ruler className="w-3.5 h-3.5 text-[#269DA5]" />
                Built-up Area Calculator
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500">Length (ft)</label>
                  <input
                    type="number"
                    min={1}
                    value={lengthFt}
                    onChange={(e) => setLengthFt(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500">Width (ft)</label>
                  <input
                    type="number"
                    min={1}
                    value={widthFt}
                    onChange={(e) => setWidthFt(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500">Floors</label>
                  <input
                    type="number"
                    min={1}
                    value={calcFloors}
                    onChange={(e) => setCalcFloors(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-bold text-[#269DA5]">{computedSqft.toLocaleString('en-IN')} sq.ft</span>
                <button
                  type="button"
                  onClick={() => {
                    onApplySqft(computedSqft, calcFloors);
                    showNotice(`Applied ${computedSqft} sq.ft (${calcFloors} floors)`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#269DA5] hover:bg-[#1E7F86] text-white text-xs font-bold"
                >
                  Apply to Estimate
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl hbt-glass-inner space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#102A43]">
                <Layers className="w-3.5 h-3.5 text-[#269DA5]" />
                Thumb-Rule Quantities ({currentSqft} sq.ft)
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2 rounded-lg bg-white/75">
                  <div className="text-slate-500">Cement</div>
                  <div className="font-bold text-[#102A43]">~{estCementBags} Bags</div>
                </div>
                <div className="p-2 rounded-lg bg-white/75">
                  <div className="text-slate-500">TMT Steel</div>
                  <div className="font-bold text-[#102A43]">~{estSteelKg.toLocaleString('en-IN')} Kg</div>
                </div>
                <div className="p-2 rounded-lg bg-white/75">
                  <div className="text-slate-500">M-Sand</div>
                  <div className="font-bold text-[#102A43]">~{estSandCft.toLocaleString('en-IN')} CFT</div>
                </div>
                <div className="p-2 rounded-lg bg-white/75">
                  <div className="text-slate-500">Bricks</div>
                  <div className="font-bold text-[#102A43]">~{estBricks.toLocaleString('en-IN')} Nos</div>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl hbt-glass-teal space-y-1.5">
              <label className="block text-xs font-bold text-[#102A43]">
                Target Budget → Rate / Sq.Ft
              </label>
              <input
                type="number"
                min={0}
                value={targetBudget}
                onChange={(e) => setTargetBudget(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
              />
              <div className="text-xs text-[#102A43]">
                Target Rate: <strong className="text-[#269DA5]">{formatINR(budgetRatePerSqft)} / sq.ft</strong>
              </div>
            </div>
          </div>
        )}

        {feedback && (
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#146C73] bg-[#E6F6F7] border border-[#A7E1E5] rounded-lg px-3 py-2">
            <Check className="w-3.5 h-3.5" />
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
};
