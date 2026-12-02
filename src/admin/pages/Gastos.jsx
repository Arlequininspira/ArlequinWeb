import { useMemo, useState } from 'react';
import { supabase, q } from '../lib/supabase';
import { useStore } from '../lib/store';
import {
  CURRENCIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, PARTNERS, partnerLabel, money, dateAR, todayISO, monthISO,
  monthLabel, totals, downloadCSV,
} from '../lib/format';
import { Modal, Field, Form, Empty, ConfirmButton, PaidByField, num, str } from '../components/ui';
import { PayRecurringModal } from './Resumen';

export default function Gastos() {
  const { transactions, recurring, clients, projects, reload } = useStore();
  const [month, setMonth] = useState(monthISO());
  const [kind, setKind] = useState('todos');
  const [cat, setCat] = useState('todas');
  const [who, setWho] = useState('todos');          // partner id, 'nadie' = sin asignar
  const [search, setSearch] = useState('');
  const [editTx, setEditTx] = useState(null);       // {} = new
  const [editRec, setEditRec] = useState(null);
  const [payRec, setPayRec] = useState(null);
  const [partnerDetail, setPartnerDetail] = useState(false);

  const clientName = (id) => clients.find((c) => c.id === id)?.name;
  const projectName = (id) => projects.find((p) => p.id === id)?.name;

  const months = useMemo(() => {
    const set = new Set(transactions.map((t) => t.date.slice(0, 7)));
    set.add(monthISO());
    return [...set].sort().reverse();
  }, [transactions]);

  const categories = useMemo(() => [...new Set(transactions.map((t) => t.category))].sort(), [transactions]);

  const filtered = transactions.filter((t) =>
    (month === 'todos' || t.date.startsWith(month)) &&
    (kind === 'todos' || t.kind === kind) &&
    (cat === 'todas' || t.category === cat) &&
    (!search || `${t.description ?? ''} ${t.category} ${clientName(t.client_id) ?? ''} ${partnerLabel(t.paid_by)}`.toLowerCase().includes(search.toLowerCase())));
  const byWho = (t) => who === 'todos' || (who === 'nadie' ? !t.paid_by : t.paid_by === who);
  const rows = filtered.filter(byWho);

  const tot = totals(rows);
  // Caja: lo que sobró (o faltó) de los meses anteriores pasa al mes elegido.
  // Usa todos los movimientos (sin filtros de tipo/categoría/búsqueda), sólo el de socio.
  const carry = useMemo(() => totals(month === 'todos' ? [] : transactions.filter((t) => t.date < `${month}-01` && byWho(t))),
    [transactions, month, who]); // eslint-disable-line react-hooks/exhaustive-deps
  const monthAll = useMemo(() => totals(transactions.filter((t) => (month === 'todos' || t.date.startsWith(month)) && byWho(t))),
    [transactions, month, who]); // eslint-disable-line react-hooks/exhaustive-deps
  const bal = (o) => o.in - o.out;
  const filtersOn = kind !== 'todos' || cat !== 'todas' || Boolean(search);
  const whoLabel = who === 'nadie' ? 'Sin asignar' : partnerLabel(who);

  const exportCSV = () => downloadCSV(`movimientos-${month}.csv`, [
    ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Cliente', 'Trabajo', 'Cobró / pagó', 'Moneda', 'Monto'],
    ...rows.map((t) => [dateAR(t.date), t.kind, t.category, t.description, clientName(t.client_id),
      projectName(t.project_id), partnerLabel(t.paid_by), t.currency, String(t.amount).replace('.', ',')]),
  ]);

  return (
    <div className="adm-page">
      <section className="adm-stats">
        {CURRENCIES.map((c) => (tot[c].in || tot[c].out || carry[c].in || carry[c].out || c === 'ARS') && (
          <div key={c} className="adm-stat-group">
            {month !== 'todos' && (
              <div className={`adm-stat ${bal(carry[c]) >= 0 ? 'in' : 'out'}`}>
                <span>Saldo anterior {c}{who !== 'todos' && ` · ${whoLabel}`}</span><b>{money(bal(carry[c]), c)}</b>
                <em>arrastrado de meses anteriores</em></div>
            )}
            <div className="adm-stat in"><span>Ingresos {c}{who !== 'todos' && ` · ${whoLabel}`}</span><b>{money(tot[c].in, c)}</b></div>
            <div className="adm-stat out"><span>Gastos {c}{who !== 'todos' && ` · ${whoLabel}`}</span><b>{money(tot[c].out, c)}</b></div>
            <div className={`adm-stat ${tot[c].in - tot[c].out >= 0 ? 'in' : 'out'}`}>
              <span>Balance {month === 'todos' ? '' : 'del mes '}{c}{who !== 'todos' && ` · ${whoLabel}`}</span><b>{money(tot[c].in - tot[c].out, c)}</b>
              {filtersOn && <em>sólo lo filtrado</em>}</div>
            <div className={`adm-stat on ${bal(carry[c]) + bal(monthAll[c]) >= 0 ? 'in' : 'out'}`}>
              <span>Disponible {c}{who !== 'todos' && ` · ${whoLabel}`}</span><b>{money(bal(carry[c]) + bal(monthAll[c]), c)}</b>
              <em>{month === 'todos' ? 'caja total' : `caja al cierre de ${monthLabel(month)}`}</em></div>
          </div>
        ))}
      </section>

      <section className="adm-panel">
        <header className="adm-panel-head">
          <h2>Movimientos</h2>
          <div className="adm-actions">
            <button className="adm-btn ghost" onClick={() => setPartnerDetail(true)}>Detalle por socio</button>
            <button className="adm-btn ghost" onClick={exportCSV} disabled={!rows.length}>Exportar CSV</button>
            <button className="adm-btn primary" onClick={() => setEditTx({ kind: 'gasto' })}>+ Movimiento</button>
          </div>
        </header>
        <div className="adm-filters">
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="todos">Todos los meses</option>
            {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="todos">Ingresos y gastos</option>
            <option value="ingreso">Sólo ingresos</option>
            <option value="gasto">Sólo gastos</option>
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="todas">Todas las categorías</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="todos">Todos los socios</option>
            {PARTNERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            <option value="nadie">Sin asignar</option>
          </select>
          <input type="search" placeholder="Buscar…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {rows.length === 0 ? <Empty>No hay movimientos para este filtro.</Empty> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Fecha</th><th>Categoría</th><th>Detalle</th><th>Cliente</th><th>Quién</th><th className="r">Monto</th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} onClick={() => setEditTx(t)} className="clickable">
                    <td>{dateAR(t.date)}</td>
                    <td><span className={`adm-tag ${t.kind}`}>{t.category}</span></td>
                    <td>{t.description}</td>
                    <td>{clientName(t.client_id)}</td>
                    <td>
                      {t.paid_by
                        ? <span className={`adm-tag ${t.kind}`}>{t.kind === 'ingreso' ? 'Cobró' : 'Pagó'} {partnerLabel(t.paid_by)}</span>
                        : <span className="adm-muted">Sin asignar</span>}
                    </td>
                    <td className={`r ${t.kind === 'ingreso' ? 'pos' : 'neg'}`}>
                      {t.kind === 'ingreso' ? '+' : '−'}{money(t.amount, t.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-panel">
        <header className="adm-panel-head">
          <h2>Gastos fijos</h2>
          <button className="adm-btn primary" onClick={() => setEditRec({})}>+ Gasto fijo</button>
        </header>
        {recurring.length === 0 ? <Empty>Cargá acá ARCA, dominios, hosting… y pagalos con un click.</Empty> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Nombre</th><th>Categoría</th><th>Frecuencia</th><th>Próximo venc.</th><th className="r">Monto</th><th /></tr></thead>
              <tbody>
                {recurring.map((r) => (
                  <tr key={r.id} className={r.active ? '' : 'muted'}>
                    <td className="clickable" onClick={() => setEditRec(r)}>{r.name}</td>
                    <td>{r.category}</td>
                    <td>{r.frequency}</td>
                    <td className={r.active && r.next_due <= todayISO() ? 'neg' : ''}>{dateAR(r.next_due)}</td>
                    <td className="r">{money(r.amount, r.currency)}</td>
                    <td className="r">{r.active && <button className="adm-btn small" onClick={() => setPayRec(r)}>Pagar</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editTx && <TxModal tx={editTx} onClose={() => setEditTx(null)} onSaved={reload} />}
      {editRec && <RecurringModal rec={editRec} onClose={() => setEditRec(null)} onSaved={reload} />}
      {payRec && <PayRecurringModal rec={payRec} onClose={() => setPayRec(null)} />}
      {partnerDetail && (
        <PartnerDetailModal
          txs={transactions.filter((t) => month === 'todos' || t.date.startsWith(month))}
          period={month === 'todos' ? 'todos los meses' : monthLabel(month)}
          onPick={(id) => { setWho(id); setPartnerDetail(false); }}
          onClose={() => setPartnerDetail(false)} />
      )}
    </div>
  );
}

// Cuánto cobró y pagó cada socio en el período (todo sale de la misma cuenta;
// es sólo para control). Click en una fila filtra los movimientos.
function PartnerDetailModal({ txs, period, onPick, onClose }) {
  const people = [...PARTNERS, { id: '', label: 'Sin asignar' }];
  const rowsFor = (p) => txs.filter((t) => (t.paid_by ?? '') === p.id);
  const curs = CURRENCIES.filter((c) => c === 'ARS' || txs.some((t) => t.currency === c));
  return (
    <Modal title={`Detalle por socio · ${period}`} onClose={onClose} width={600}>
      <div className="adm-table-wrap">
        <table className="adm-table">
          <thead><tr><th>Socio</th><th className="r">Cobró</th><th className="r">Pagó</th><th className="r">Movimientos</th></tr></thead>
          <tbody>
            {people.map((p) => {
              const list = rowsFor(p);
              if (!p.id && !list.length) return null;
              const tot = totals(list);
              return (
                <tr key={p.id || 'none'} className="clickable" onClick={() => onPick(p.id || 'nadie')} title="Ver sus movimientos">
                  <td>{p.label}</td>
                  <td className="r pos">{curs.map((c) => <div key={c}>{money(tot[c].in, c)}</div>)}</td>
                  <td className="r neg">{curs.map((c) => <div key={c}>{money(tot[c].out, c)}</div>)}</td>
                  <td className="r">{list.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="adm-muted adm-note">Tocá un socio para ver sus movimientos.</p>
    </Modal>
  );
}

function TxModal({ tx, onClose, onSaved }) {
  const { clients, projects, me } = useStore();
  const isNew = !tx.id;
  const [kind, setKind] = useState(tx.kind ?? 'gasto');
  const [clientId, setClientId] = useState(tx.client_id ?? '');
  const cats = kind === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const save = async (fd) => {
    const row = {
      kind,
      date: fd.get('date'),
      amount: num(fd, 'amount'),
      currency: fd.get('currency'),
      category: str(fd, 'category') ?? 'Otros',
      description: str(fd, 'description'),
      client_id: clientId || null,
      project_id: str(fd, 'project_id'),
      paid_by: str(fd, 'paid_by'),
    };
    if (row.amount <= 0) throw new Error('El monto debe ser mayor a 0');
    await q(isNew ? supabase.from('transactions').insert(row) : supabase.from('transactions').update(row).eq('id', tx.id));
    await onSaved();
    onClose();
  };

  const remove = async () => {
    await q(supabase.from('transactions').delete().eq('id', tx.id));
    await onSaved();
    onClose();
  };

  return (
    <Modal title={isNew ? 'Nuevo movimiento' : 'Editar movimiento'} onClose={onClose}>
      <div className="adm-segmented">
        <button type="button" className={kind === 'gasto' ? 'on out' : ''} onClick={() => setKind('gasto')}>Gasto</button>
        <button type="button" className={kind === 'ingreso' ? 'on in' : ''} onClick={() => setKind('ingreso')}>Ingreso</button>
      </div>
      <Form onSubmit={save} onCancel={onClose} danger={!isNew && <ConfirmButton onConfirm={remove} />}>
        <Field label="Fecha"><input type="date" name="date" defaultValue={tx.date ?? todayISO()} required /></Field>
        <Field label="Monto">
          <div className="adm-input-group">
            <input name="amount" inputMode="decimal" defaultValue={tx.amount ?? ''} required autoFocus />
            <select name="currency" defaultValue={tx.currency ?? 'ARS'}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
        </Field>
        <Field label="Categoría">
          <input name="category" list="adm-cats" defaultValue={tx.category ?? cats[0]} required />
          <datalist id="adm-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Cliente (opcional)">
          <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">—</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        {clientId && (
          <Field label="Trabajo (opcional)">
            <select name="project_id" defaultValue={tx.project_id ?? ''}>
              <option value="">—</option>
              {projects.filter((p) => p.client_id === clientId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        )}
        <PaidByField label={kind === 'gasto' ? '¿Quién pagó?' : '¿Quién cobró?'} defaultValue={isNew ? me : tx.paid_by} />
        <Field label="Detalle" wide><input name="description" defaultValue={tx.description ?? ''} /></Field>
      </Form>
    </Modal>
  );
}

function RecurringModal({ rec, onClose, onSaved }) {
  const isNew = !rec.id;

  const save = async (fd) => {
    const row = {
      name: str(fd, 'name'),
      category: str(fd, 'category') ?? 'Otros',
      amount: num(fd, 'amount'),
      currency: fd.get('currency'),
      frequency: fd.get('frequency'),
      next_due: fd.get('next_due'),
      active: fd.get('active') === 'on',
      notes: str(fd, 'notes'),
    };
    await q(isNew ? supabase.from('recurring_expenses').insert(row) : supabase.from('recurring_expenses').update(row).eq('id', rec.id));
    await onSaved();
    onClose();
  };

  const remove = async () => {
    await q(supabase.from('recurring_expenses').delete().eq('id', rec.id));
    await onSaved();
    onClose();
  };

  return (
    <Modal title={isNew ? 'Nuevo gasto fijo' : 'Editar gasto fijo'} onClose={onClose}>
      <Form onSubmit={save} onCancel={onClose} danger={!isNew && <ConfirmButton onConfirm={remove} />}>
        <Field label="Nombre" wide><input name="name" defaultValue={rec.name ?? ''} placeholder="Monotributo ARCA, dominio .com.ar…" required autoFocus /></Field>
        <Field label="Categoría">
          <input name="category" list="adm-exp-cats" defaultValue={rec.category ?? 'ARCA'} required />
          <datalist id="adm-exp-cats">{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Monto">
          <div className="adm-input-group">
            <input name="amount" inputMode="decimal" defaultValue={rec.amount ?? ''} required />
            <select name="currency" defaultValue={rec.currency ?? 'ARS'}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
        </Field>
        <Field label="Frecuencia">
          <select name="frequency" defaultValue={rec.frequency ?? 'mensual'}>
            <option value="mensual">Mensual</option>
            <option value="anual">Anual</option>
          </select>
        </Field>
        <Field label="Próximo vencimiento"><input type="date" name="next_due" defaultValue={rec.next_due ?? todayISO()} required /></Field>
        <Field label="Notas" wide><input name="notes" defaultValue={rec.notes ?? ''} /></Field>
        <label className="adm-check wide"><input type="checkbox" name="active" defaultChecked={rec.active ?? true} /> Activo</label>
      </Form>
    </Modal>
  );
}
