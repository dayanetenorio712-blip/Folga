import { useState, useEffect, useCallback, useRef } from "react";

// ─── DESIGN TOKENS ────────────────────────────────────────
const T = {
  bg: '#F7F2E8', surface: '#FFFFFF', surfaceAlt: '#EEE9DA',
  ink: '#1A1F1A', inkSoft: '#4A5248', inkMuted: '#8A938A',
  line: 'rgba(26,31,26,0.07)',
  primary: '#1F8D5A', primarySoft: '#D4F0E2', primaryInk: '#0A3D26',
  accent: '#C8F135', accentInk: '#1A1F1A',
  coral: '#F04E3E', coralSoft: '#FDEAE8',
  sun: '#F5A623', sunSoft: '#FEF0D6',
  sky: '#4A90D9', skySoft: '#D6E8F7',
  plum: '#6B4FD8', plumSoft: '#E8E2FA',
  shadow: '0 2px 8px rgba(26,31,26,0.06), 0 0 0 0.5px rgba(26,31,26,0.06)',
  shadowMd: '0 8px 24px rgba(26,31,26,0.10), 0 0 0 0.5px rgba(26,31,26,0.06)',
};
const DISPLAY = '"Instrument Serif", Georgia, serif';
const BODY = '"Geist", "DM Sans", system-ui, sans-serif';

function brl(n, cents = true) {
  return 'R$\u00a0' + Math.abs(n).toLocaleString('pt-BR', {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
}

const MONTHS_PT = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

// ─── CATEGORIAS ────────────────────────────────────────────
const CATS = [
  { id: 'alimentacao', label: 'Alimentação',   icon: '🍔', color: T.coral,   keywords: ['ifood','rappi','uber eats','restaurante','lanchonete','padaria','pão de açúcar','extra','carrefour','mercado','supermercado','hortifruti','açougue','pizzaria','hamburger','sushi','delivery','mc donald','burger','starbucks','café'] },
  { id: 'transporte',  label: 'Transporte',    icon: '🚗', color: T.sky,     keywords: ['uber','99','cabify','taxi','gasolina','combustível','posto','shell','ipiranga','metrô','ônibus','estacionamento','pedágio','detran','multa','carro','moto','bpk','localiza','movida'] },
  { id: 'moradia',     label: 'Moradia',       icon: '🏠', color: T.inkMuted,keywords: ['aluguel','condomínio','luz','energia','água','saneamento','gás','internet','net','claro','vivo','tim','oi','telefone','seguro residencial','iptu'] },
  { id: 'saude',       label: 'Saúde',         icon: '💊', color: T.primary, keywords: ['farmácia','drogasil','droga raia','ultrafarma','consultório','médico','hospital','clínica','exame','plano de saúde','unimed','bradesco saúde','amil','odonto','dentista','psicólogo','terapia','academia','smartfit','bodytech','bluefit'] },
  { id: 'compras',     label: 'Compras',       icon: '🛍️', color: T.sun,     keywords: ['amazon','mercado livre','shopee','shein','renner','c&a','riachuelo','zara','hm','americanas','magazine','casas bahia','ponto frio','steam','playstation','xbox','apple','samsung','livraria','saraiva','cultura'] },
  { id: 'lazer',       label: 'Lazer',         icon: '🎉', color: T.plum,    keywords: ['netflix','spotify','youtube','disney','hbo','prime','globoplay','paramount','apple tv','deezer','cinema','ingresso','show','teatro','bar','balada','clube','jogo','loteria','viagem','hotel','airbnb','booking'] },
  { id: 'assinaturas', label: 'Assinaturas',   icon: '📱', color: T.sky,     keywords: ['assinatura','mensalidade','plano','recorrente','icloud','google one','dropbox','adobe','microsoft','office','antivirus','vpn'] },
  { id: 'educacao',    label: 'Educação',      icon: '📚', color: T.primary, keywords: ['escola','faculdade','curso','udemy','alura','coursera','duolingo','livro','material','papelaria','mensalidade escolar'] },
  { id: 'receita',     label: 'Receita',       icon: '💰', color: T.primary, keywords: ['salário','pagamento recebido','transferência recebida','pix recebido','rendimento','dividendo','cashback'] },
  { id: 'outros',      label: 'Outros',        icon: '✨', color: T.inkMuted, keywords: [] },
];

function guessCat(desc) {
  const d = (desc || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const cat of CATS) {
    if (cat.keywords.some(k => d.includes(k.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))) return cat.id;
  }
  return 'outros';
}

function getCat(id) { return CATS.find(c => c.id === id) || CATS[CATS.length - 1]; }

// ─── STORAGE ───────────────────────────────────────────────
const STORAGE_KEY = 'folga-v1';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { txs: [], budgets: {}, income: 0, dreams: [] };
}

function saveState(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
}

// ─── CSV PARSERS ───────────────────────────────────────────
function parseNubankCSV(text) {
  // Nubank format: Data,Valor,Identificador,Descrição
  // or: date,title,amount
  const lines = text.trim().split('\n').filter(Boolean);
  const header = lines[0].toLowerCase();
  const txs = [];

  if (header.includes('identificador') || header.includes('descrição')) {
    // Cartão Nubank: Data,Valor,Identificador,Descrição
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/"/g, ''));
      if (cols.length < 4) continue;
      const [date, valor, , desc] = cols;
      const amount = parseFloat(valor.replace(',', '.'));
      if (isNaN(amount) || !date) continue;
      txs.push({ id: Date.now() + i, date, desc, amount: -Math.abs(amount), cat: guessCat(desc), source: 'nubank', confirmed: false });
    }
  } else if (header.includes('date') || header.includes('title')) {
    // Nubank conta corrente: date,title,amount
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/"/g, ''));
      if (cols.length < 3) continue;
      const [date, desc, valor] = cols;
      const amount = parseFloat(valor.replace(',', '.'));
      if (isNaN(amount) || !date) continue;
      txs.push({ id: Date.now() + i, date, desc, amount, cat: amount > 0 ? 'receita' : guessCat(desc), source: 'nubank', confirmed: false });
    }
  } else {
    // Formato genérico: tenta data, desc, valor
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim().replace(/"/g, ''));
      if (cols.length < 3) continue;
      const date = cols[0];
      const desc = cols[1] || cols[cols.length - 2] || '';
      const valorStr = cols[cols.length - 1];
      const amount = parseFloat(valorStr.replace(/[^\d.,-]/g, '').replace(',', '.'));
      if (isNaN(amount) || !date) continue;
      txs.push({ id: Date.now() + i, date, desc, amount, cat: amount > 0 ? 'receita' : guessCat(desc), source: 'importado', confirmed: false });
    }
  }
  return txs;
}

// ─── PRIMITIVES ────────────────────────────────────────────
function Card({ children, style, onClick, tint, pad = 20 }) {
  return (
    <div onClick={onClick} style={{
      background: tint || T.surface, borderRadius: 22, padding: pad,
      boxShadow: T.shadow, cursor: onClick ? 'pointer' : 'default',
      WebkitTapHighlightColor: 'transparent', ...style,
    }}>{children}</div>
  );
}

function Btn({ children, variant = 'primary', full, onClick, style, disabled }) {
  const vs = {
    primary: { bg: T.ink, color: T.bg },
    accent:  { bg: T.accent, color: T.accentInk },
    soft:    { bg: T.surfaceAlt, color: T.ink },
    ghost:   { bg: 'transparent', color: T.ink, border: `1.5px solid ${T.line}` },
    green:   { bg: T.primary, color: '#fff' },
    danger:  { bg: T.coralSoft, color: T.coral },
  }[variant] || {};
  return (
    <button onClick={disabled ? undefined : onClick} style={{
      width: full ? '100%' : 'auto', background: vs.bg, color: vs.color,
      border: vs.border || 'none', borderRadius: 14, padding: '12px 20px',
      fontFamily: BODY, fontSize: 14, fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
      opacity: disabled ? 0.45 : 1, transition: 'opacity 150ms', ...style,
    }}>{children}</button>
  );
}

function Bar({ value, color, height = 5 }) {
  return (
    <div style={{ height, borderRadius: height, background: T.surfaceAlt, overflow: 'hidden' }}>
      <div style={{ width: `${Math.min(100, Math.max(0, value * 100))}%`, height: '100%', background: color, borderRadius: height, transition: 'width 500ms ease' }} />
    </div>
  );
}

function Tag({ children, color, bg }) {
  return <span style={{ background: bg, color, fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 4 }}>{children}</span>;
}

function SLabel({ children, action, actionLabel }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <span style={{ fontSize: 10.5, fontWeight: 700, color: T.inkMuted, letterSpacing: 1, textTransform: 'uppercase' }}>{children}</span>
      {action && <button onClick={action} style={{ background: 'none', border: 'none', color: T.primary, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}>{actionLabel}</button>}
    </div>
  );
}

function Lupi({ size = 60, mood = 'happy' }) {
  const c = '#C08A5A', cd = '#9A6A3A';
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 100 90" style={{ flexShrink: 0 }}>
      <ellipse cx="50" cy="86" rx="26" ry="3" fill="rgba(0,0,0,0.10)" />
      <ellipse cx="22" cy="21" rx="9" ry="8" fill={cd} transform="rotate(-15 22 21)" />
      <ellipse cx="78" cy="21" rx="9" ry="8" fill={cd} transform="rotate(15 78 21)" />
      <ellipse cx="22" cy="22" rx="4" ry="4" fill="#4A2C0A" transform="rotate(-15 22 22)" />
      <ellipse cx="78" cy="22" rx="4" ry="4" fill="#4A2C0A" transform="rotate(15 78 22)" />
      <ellipse cx="50" cy="46" rx="37" ry="33" fill={c} />
      {mood === 'happy' && <>
        <circle cx="37" cy="33" r="3" fill="#1A1F1A" /><circle cx="63" cy="33" r="3" fill="#1A1F1A" />
        <circle cx="38" cy="32" r="1.1" fill="#fff" /><circle cx="64" cy="32" r="1.1" fill="#fff" />
        <path d="M44 58 q6 5 12 0" stroke="#1A1F1A" strokeWidth="2" fill="none" strokeLinecap="round" />
      </>}
      {mood === 'concerned' && <>
        <circle cx="37" cy="33" r="3" fill="#1A1F1A" /><circle cx="63" cy="33" r="3" fill="#1A1F1A" />
        <path d="M44 62 q6 -3 12 0" stroke="#1A1F1A" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M34 28 q3 -3 6 0" stroke="#1A1F1A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <path d="M60 28 q3 -3 6 0" stroke="#1A1F1A" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </>}
      {mood === 'wink' && <>
        <circle cx="37" cy="33" r="3" fill="#1A1F1A" />
        <circle cx="38" cy="32" r="1.1" fill="#fff" />
        <path d="M58 33 q5 -2 10 0" stroke="#1A1F1A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        <path d="M44 58 q6 5 12 0" stroke="#1A1F1A" strokeWidth="2" fill="none" strokeLinecap="round" />
      </>}
      <ellipse cx="28" cy="48" rx="5" ry="3" fill="#FF9B8A" opacity="0.5" />
      <ellipse cx="72" cy="48" rx="5" ry="3" fill="#FF9B8A" opacity="0.5" />
      <ellipse cx="50" cy="55" rx="13" ry="10" fill="#D4A06A" />
      <ellipse cx="46" cy="53" rx="1.3" ry="2" fill="#1A1F1A" />
      <ellipse cx="54" cy="53" rx="1.3" ry="2" fill="#1A1F1A" />
    </svg>
  );
}

// Phone shell
function Phone({ children }) {
  return (
    <div style={{
      width: 390, maxWidth: '100%', background: T.bg,
      borderRadius: 48, overflow: 'hidden',
      boxShadow: '0 0 0 10px #1A1F1A, 0 40px 80px rgba(0,0,0,0.3)',
      display: 'flex', flexDirection: 'column', minHeight: 720,
      fontFamily: BODY, position: 'relative',
    }}>
      <div style={{ padding: '14px 28px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0, background: T.bg, zIndex: 10, position: 'sticky', top: 0 }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>9:41</span>
        <div style={{ width: 120, height: 30, background: '#1A1F1A', borderRadius: 999, position: 'absolute', left: '50%', transform: 'translateX(-50%)' }} />
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          <svg width="16" height="12" viewBox="0 0 19 12"><rect x="0" y="7.5" width="3.2" height="4.5" rx="0.6" fill={T.ink}/><rect x="4.8" y="5" width="3.2" height="7" rx="0.6" fill={T.ink}/><rect x="9.6" y="2.5" width="3.2" height="9.5" rx="0.6" fill={T.ink}/><rect x="14.4" y="0" width="3.2" height="12" rx="0.6" fill={T.ink}/></svg>
          <svg width="24" height="12" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="23" height="12" rx="3.5" stroke={T.ink} strokeOpacity="0.3" fill="none"/><rect x="2" y="2" width="17" height="9" rx="2" fill={T.ink}/><rect x="24" y="4" width="2.5" height="5" rx="1.25" fill={T.ink} opacity="0.4"/></svg>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', scrollbarWidth: 'none' }}>
        {children}
      </div>
    </div>
  );
}

function TabBar({ tab, setTab, pendingCount }) {
  const tabs = [
    { id: 'home', label: 'Casa', icon: '⌂' },
    { id: 'gastos', label: 'Gastos', icon: '≡' },
    { id: 'importar', label: 'Importar', icon: '↑', badge: pendingCount },
    { id: 'sonhos', label: 'Sonhos', icon: '✦' },
    { id: 'eu', label: 'Eu', icon: '◉' },
  ];
  return (
    <div style={{ position: 'sticky', bottom: 0, margin: '0 10px 10px', borderRadius: 22, background: T.surface, boxShadow: T.shadowMd, display: 'flex', height: 60, zIndex: 40 }}>
      {tabs.map(t => {
        const active = tab === t.id;
        return (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ flex: 1, border: 'none', background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, color: active ? T.ink : T.inkMuted, position: 'relative' }}>
            <span style={{ fontSize: 18, lineHeight: 1 }}>{t.icon}</span>
            <span style={{ fontSize: 9.5, fontWeight: 600 }}>{t.label}</span>
            {t.badge > 0 && <div style={{ position: 'absolute', top: 6, right: '20%', background: T.coral, color: '#fff', width: 16, height: 16, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 800 }}>{t.badge}</div>}
            {active && <div style={{ position: 'absolute', bottom: 4, width: 20, height: 3, borderRadius: 2, background: T.primary }} />}
          </button>
        );
      })}
    </div>
  );
}

// ─── IMPORTAR SCREEN ───────────────────────────────────────
function ScreenImportar({ state, setState, go }) {
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);
  const [preview, setPreview] = useState(null); // txs aguardando confirmação
  const [aiMsg, setAiMsg] = useState('');
  const fileRef = useRef();

  const handleFile = async (file) => {
    if (!file || !file.name.endsWith('.csv')) { alert('Selecione um arquivo .csv'); return; }
    setProcessing(true);
    const text = await file.text();
    const txs = parseNubankCSV(text);
    if (txs.length === 0) { alert('Não consegui ler o arquivo. Verifique o formato.'); setProcessing(false); return; }
    // IA para categorizar em batch
    setProcessing(false);
    setAiRunning(true);
    try {
      const sample = txs.map(t => `${t.desc} | ${t.amount}`).slice(0, 30).join('\n');
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 1000,
          system: `Você categoriza transações financeiras brasileiras. 
Responda APENAS com JSON: {"cats": ["cat1","cat2",...]} na mesma ordem das transações.
Categorias disponíveis: alimentacao, transporte, moradia, saude, compras, lazer, assinaturas, educacao, receita, outros.
Para valores positivos, use "receita". Para salário, use "receita". Seja preciso.`,
          messages: [{ role: 'user', content: `Categorize estas ${txs.length} transações:\n${sample}` }]
        })
      });
      const data = await res.json();
      const txt = data.content?.[0]?.text || '';
      const match = txt.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        const aiCats = parsed.cats || [];
        txs.forEach((t, i) => { if (aiCats[i] && CATS.find(c => c.id === aiCats[i])) t.cat = aiCats[i]; });
        setAiMsg(`✦ Categoriei ${txs.length} transações automaticamente`);
      }
    } catch { setAiMsg('Categorização básica aplicada'); }
    setAiRunning(false);
    setPreview(txs);
  };

  const onDrop = (e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); };
  const onFileChange = (e) => handleFile(e.target.files[0]);

  const confirmAll = () => {
    if (!preview) return;
    setState(s => {
      const existing = new Set(s.txs.map(t => `${t.date}|${t.desc}|${t.amount}`));
      const novas = preview.filter(t => !existing.has(`${t.date}|${t.desc}|${t.amount}`));
      const updated = { ...s, txs: [...s.txs, ...novas.map(t => ({ ...t, confirmed: true }))] };
      saveState(updated);
      return updated;
    });
    setPreview(null);
    setAiMsg('');
    go('gastos');
  };

  const updateCat = (idx, catId) => {
    setPreview(prev => prev.map((t, i) => i === idx ? { ...t, cat: catId } : t));
  };

  const removeFromPreview = (idx) => {
    setPreview(prev => prev.filter((_, i) => i !== idx));
  };

  if (preview) return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: T.inkMuted, letterSpacing: 0.5 }}>REVISÃO</div>
        <h1 style={{ margin: '4px 0 0', fontFamily: DISPLAY, fontSize: 28, fontStyle: 'italic', letterSpacing: -0.5 }}>{preview.length} transações</h1>
        {aiMsg && <div style={{ marginTop: 8, background: T.primarySoft, color: T.primaryInk, padding: '8px 12px', borderRadius: 10, fontSize: 12.5, fontWeight: 600 }}>{aiMsg}</div>}
      </div>

      <div style={{ padding: '14px 16px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Card pad={14} tint={T.primarySoft}>
          <div style={{ fontSize: 10, fontWeight: 700, color: T.primaryInk, letterSpacing: 0.4 }}>ENTRADAS</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 22, fontStyle: 'italic', color: T.primary, marginTop: 4 }}>
            {brl(preview.filter(t => t.amount > 0).reduce((a, b) => a + b.amount, 0), false)}
          </div>
        </Card>
        <Card pad={14} tint={T.coralSoft}>
          <div style={{ fontSize: 10, fontWeight: 700, color: T.coral, letterSpacing: 0.4 }}>SAÍDAS</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 22, fontStyle: 'italic', color: T.coral, marginTop: 4 }}>
            {brl(preview.filter(t => t.amount < 0).reduce((a, b) => a + Math.abs(b.amount), 0), false)}
          </div>
        </Card>
      </div>

      <div style={{ padding: '14px 16px 0' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Btn variant="green" full onClick={confirmAll}>✓ Confirmar tudo e importar</Btn>
          <Btn variant="ghost" onClick={() => setPreview(null)}>Cancelar</Btn>
        </div>
        <Card pad={4}>
          {preview.map((t, i) => {
            const cat = getCat(t.cat);
            return (
              <div key={i} style={{ padding: '10px 12px', borderBottom: i < preview.length - 1 ? `0.5px solid ${T.line}` : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 9, background: cat.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, flexShrink: 0 }}>{cat.icon}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.desc}</div>
                    <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 1 }}>{t.date}</div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13, color: t.amount > 0 ? T.primary : T.ink, flexShrink: 0 }}>
                    {t.amount > 0 ? '+' : '−'} {brl(Math.abs(t.amount))}
                  </div>
                  <button onClick={() => removeFromPreview(i)} style={{ background: 'none', border: 'none', color: T.coral, cursor: 'pointer', fontSize: 16, padding: '0 0 0 4px', flexShrink: 0 }}>×</button>
                </div>
                {/* cat selector */}
                <div style={{ marginTop: 7, display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {CATS.filter(c => c.id !== 'outros').slice(0, 6).map(c => (
                    <button key={c.id} onClick={() => updateCat(i, c.id)} style={{ padding: '3px 8px', borderRadius: 8, border: 'none', background: t.cat === c.id ? c.color : T.surfaceAlt, color: t.cat === c.id ? '#fff' : T.inkSoft, fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: BODY }}>
                      {c.icon} {c.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </Card>
      </div>
      <div style={{ height: 16 }} />
    </div>
  );

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: T.inkMuted, letterSpacing: 0.5 }}>IMPORTAR</div>
        <h1 style={{ margin: '4px 0 0', fontFamily: DISPLAY, fontSize: 30, fontStyle: 'italic', letterSpacing: -0.5 }}>Extrato do banco</h1>
        <div style={{ fontSize: 13, color: T.inkSoft, marginTop: 4 }}>Funciona com Nubank, Inter, e qualquer banco que exporte CSV.</div>
      </div>

      {/* upload zone */}
      <div style={{ padding: '16px 16px 0' }}>
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => fileRef.current?.click()}
          style={{
            border: `2px dashed ${dragging ? T.primary : T.inkMuted}`,
            borderRadius: 20, padding: '40px 24px', textAlign: 'center', cursor: 'pointer',
            background: dragging ? T.primarySoft : T.surface,
            transition: 'all 150ms',
          }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>{processing || aiRunning ? '⏳' : '📂'}</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 20, fontStyle: 'italic', marginBottom: 6 }}>
            {processing ? 'Lendo arquivo...' : aiRunning ? 'IA categorizando...' : 'Solte o CSV aqui'}
          </div>
          <div style={{ fontSize: 13, color: T.inkMuted }}>
            {aiRunning ? 'Vai levar alguns segundos' : 'ou clique para selecionar'}
          </div>
          <input ref={fileRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={onFileChange} />
        </div>
      </div>

      {/* passo a passo */}
      <div style={{ padding: '20px 16px 0' }}>
        <SLabel>Como exportar do Nubank</SLabel>
        <Card pad={18}>
          {[
            { n: '1', text: 'Abra o app Nubank' },
            { n: '2', text: 'Vá em "Meu cartão" ou "Minha conta"' },
            { n: '3', text: 'Toque nos 3 pontos (···) no canto superior' },
            { n: '4', text: 'Escolha "Exportar extrato" → CSV' },
            { n: '5', text: 'Importe aqui' },
          ].map((s, i, arr) => (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', paddingBottom: i < arr.length - 1 ? 12 : 0, marginBottom: i < arr.length - 1 ? 12 : 0, borderBottom: i < arr.length - 1 ? `0.5px solid ${T.line}` : 'none' }}>
              <div style={{ width: 26, height: 26, borderRadius: 8, background: T.primarySoft, color: T.primaryInk, fontWeight: 800, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{s.n}</div>
              <div style={{ fontSize: 13.5, paddingTop: 3 }}>{s.text}</div>
            </div>
          ))}
        </Card>
      </div>

      {/* outros bancos */}
      <div style={{ padding: '16px 16px 0' }}>
        <SLabel>Outros bancos</SLabel>
        <Card pad={16}>
          <div style={{ fontSize: 13, color: T.inkSoft, lineHeight: 1.6 }}>
            Qualquer banco que exporte extrato em <strong>.csv</strong> funciona — Inter, Itaú, Bradesco, Santander, C6, XP. O formato pode variar, mas a Lupi tenta entender automaticamente.
          </div>
        </Card>
      </div>

      {/* lançamento manual */}
      <div style={{ padding: '16px 16px 0' }}>
        <Card pad={16} tint={T.surfaceAlt} onClick={() => go('lancamento')} style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
          <div style={{ fontSize: 28 }}>⚡</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Prefere lançar na mão?</div>
            <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 2 }}>Rápido, 2 toques</div>
          </div>
          <span style={{ color: T.inkMuted }}>›</span>
        </Card>
      </div>
      <div style={{ height: 16 }} />
    </div>
  );
}

// ─── HOME SCREEN ───────────────────────────────────────────
function ScreenHome({ state, go }) {
  const now = new Date();
  const mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const txsMes = state.txs.filter(t => t.date?.startsWith(mk));
  const receita = txsMes.filter(t => t.amount > 0).reduce((a, b) => a + b.amount, 0);
  const gastos = txsMes.filter(t => t.amount < 0).reduce((a, b) => a + Math.abs(b.amount), 0);
  const saldo = receita - gastos;
  const income = receita || state.income || 0;
  const pct = income > 0 ? saldo / income : 0;

  const catSpend = {};
  txsMes.filter(t => t.amount < 0).forEach(t => { catSpend[t.cat] = (catSpend[t.cat] || 0) + Math.abs(t.amount); });
  const topCats = Object.entries(catSpend).sort((a, b) => b[1] - a[1]).slice(0, 4);

  const hasData = txsMes.length > 0;
  const mood = saldo < 0 ? 'concerned' : saldo > income * 0.3 ? 'happy' : 'wink';

  const lupiMsg = !hasData
    ? 'Importe seu extrato ou lance um gasto pra eu começar a te ajudar!'
    : saldo < 0
    ? `Saldo negativo em R$ ${brl(Math.abs(saldo), false)}. Hora de revisar os gastos.`
    : gastos > income * 0.85
    ? `Você já usou ${Math.round((gastos / income) * 100)}% da renda. Vai com calma nos próximos dias.`
    : `Faltam ${30 - now.getDate()} dias. Pode gastar até ${brl(saldo / Math.max(1, 30 - now.getDate()), false)}/dia e fechar no positivo.`;

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '12px 20px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 12, color: T.inkMuted, fontWeight: 500 }}>{MONTHS_PT[now.getMonth()]} {now.getFullYear()}</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 28, fontStyle: 'italic', letterSpacing: -0.5, marginTop: 2 }}>Bom dia! 👋</div>
        </div>
        {!hasData && (
          <Btn variant="accent" onClick={() => go('importar')} style={{ fontSize: 12, padding: '8px 14px' }}>↑ Importar extrato</Btn>
        )}
      </div>

      {/* hero */}
      <div style={{ padding: '0 14px' }}>
        <Card pad={0} style={{ background: `linear-gradient(145deg, ${T.primary}, #156040)`, color: '#fff', overflow: 'hidden', position: 'relative' }}>
          <div style={{ position: 'absolute', right: -30, top: -30, width: 160, height: 160, borderRadius: '50%', background: T.accent, opacity: 0.15, filter: 'blur(6px)' }} />
          <div style={{ padding: '20px 20px 0', position: 'relative' }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.5, opacity: 0.8 }}>FÔLEGO DO MÊS</div>
            <div style={{ fontFamily: DISPLAY, fontSize: 48, fontStyle: 'italic', lineHeight: 1, marginTop: 6 }}>
              {hasData ? brl(saldo, false) : '—'}
            </div>
            {hasData && <div style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>de {brl(income, false)} · {Math.round(pct * 100)}% disponível</div>}
            <div style={{ marginTop: 14, height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, Math.max(0, pct * 100))}%`, height: '100%', background: T.accent, borderRadius: 999 }} />
            </div>
          </div>
          <div style={{ padding: '14px 16px 16px', display: 'flex', gap: 12, alignItems: 'flex-start', borderTop: '1px solid rgba(255,255,255,0.12)', marginTop: 16, position: 'relative' }}>
            <Lupi size={44} mood={mood} />
            <div style={{ flex: 1, fontSize: 13, lineHeight: 1.5, opacity: 0.9 }}>{lupiMsg}</div>
          </div>
        </Card>
      </div>

      {/* resumo */}
      {hasData && (
        <>
          <div style={{ padding: '14px 14px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Card pad={14} tint={T.primarySoft}>
              <div style={{ fontSize: 10, fontWeight: 700, color: T.primaryInk, letterSpacing: 0.4 }}>ENTROU</div>
              <div style={{ fontFamily: DISPLAY, fontSize: 24, fontStyle: 'italic', color: T.primary, marginTop: 4 }}>{brl(receita, false)}</div>
              <div style={{ fontSize: 11, color: T.primaryInk, opacity: 0.7, marginTop: 2 }}>{txsMes.filter(t => t.amount > 0).length} entrada(s)</div>
            </Card>
            <Card pad={14} tint={T.coralSoft}>
              <div style={{ fontSize: 10, fontWeight: 700, color: T.coral, letterSpacing: 0.4 }}>SAIU</div>
              <div style={{ fontFamily: DISPLAY, fontSize: 24, fontStyle: 'italic', color: T.coral, marginTop: 4 }}>{brl(gastos, false)}</div>
              <div style={{ fontSize: 11, color: T.coral, opacity: 0.8, marginTop: 2 }}>{txsMes.filter(t => t.amount < 0).length} gasto(s)</div>
            </Card>
          </div>

          {/* ações rápidas */}
          <div style={{ padding: '14px 14px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Card pad={14} onClick={() => go('lancamento')} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: T.primarySoft, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>⚡</div>
              <div><div style={{ fontSize: 13, fontWeight: 600 }}>Lançar gasto</div><div style={{ fontSize: 11, color: T.inkMuted }}>2 toques</div></div>
            </Card>
            <Card pad={14} onClick={() => go('importar')} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: T.skySoft, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>📂</div>
              <div><div style={{ fontSize: 13, fontWeight: 600 }}>Importar CSV</div><div style={{ fontSize: 11, color: T.inkMuted }}>extrato</div></div>
            </Card>
          </div>

          {/* top categorias */}
          {topCats.length > 0 && (
            <div style={{ padding: '14px 14px 0' }}>
              <SLabel action={() => go('gastos')} actionLabel="Ver tudo →">Maiores gastos</SLabel>
              <Card pad={4}>
                {topCats.map(([catId, val], i, arr) => {
                  const cat = getCat(catId);
                  return (
                    <div key={catId} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderBottom: i < arr.length - 1 ? `0.5px solid ${T.line}` : 'none' }}>
                      <div style={{ width: 32, height: 32, borderRadius: 9, background: cat.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{cat.icon}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 5 }}>{cat.label}</div>
                        <Bar value={val / (gastos || 1)} color={cat.color} height={4} />
                      </div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: T.ink }}>{brl(val, false)}</div>
                    </div>
                  );
                })}
              </Card>
            </div>
          )}
        </>
      )}

      {/* sem dados */}
      {!hasData && (
        <div style={{ padding: '20px 14px 0' }}>
          <Card pad={24} style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><Lupi size={72} mood="wink" /></div>
            <div style={{ fontFamily: DISPLAY, fontSize: 22, fontStyle: 'italic', marginBottom: 8 }}>Vamos começar?</div>
            <div style={{ fontSize: 13.5, color: T.inkSoft, lineHeight: 1.6, marginBottom: 18 }}>
              Importe seu extrato do Nubank ou outro banco — a Lupi categoriza tudo automaticamente.
            </div>
            <Btn variant="green" full onClick={() => go('importar')}>📂 Importar extrato</Btn>
            <div style={{ margin: '10px 0', fontSize: 12, color: T.inkMuted }}>ou</div>
            <Btn variant="soft" full onClick={() => go('lancamento')}>⚡ Lançar na mão</Btn>
          </Card>
        </div>
      )}
      <div style={{ height: 16 }} />
    </div>
  );
}

// ─── GASTOS SCREEN ─────────────────────────────────────────
function ScreenGastos({ state, setState, go }) {
  const now = new Date();
  const [mes, setMes] = useState({ m: now.getMonth(), y: now.getFullYear() });
  const mk = `${mes.y}-${String(mes.m + 1).padStart(2, '0')}`;
  const txsMes = state.txs.filter(t => t.date?.startsWith(mk)).sort((a, b) => b.date.localeCompare(a.date));
  const gastos = txsMes.filter(t => t.amount < 0).reduce((a, b) => a + Math.abs(b.amount), 0);
  const receita = txsMes.filter(t => t.amount > 0).reduce((a, b) => a + b.amount, 0);

  const catSpend = {};
  txsMes.filter(t => t.amount < 0).forEach(t => { catSpend[t.cat] = (catSpend[t.cat] || 0) + Math.abs(t.amount); });
  const sortedCats = Object.entries(catSpend).sort((a, b) => b[1] - a[1]);

  const prevMonth = () => setMes(p => { let m = p.m - 1, y = p.y; if (m < 0) { m = 11; y--; } return { m, y }; });
  const nextMonth = () => setMes(p => { let m = p.m + 1, y = p.y; if (m > 11) { m = 0; y++; } return { m, y }; });

  const deleteTx = (id) => {
    setState(s => { const updated = { ...s, txs: s.txs.filter(t => t.id !== id) }; saveState(updated); return updated; });
  };

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '12px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontFamily: DISPLAY, fontSize: 30, fontStyle: 'italic', letterSpacing: -0.5 }}>Gastos</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button onClick={prevMonth} style={{ background: T.surfaceAlt, border: 'none', borderRadius: 10, width: 30, height: 30, cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 600, minWidth: 90, textAlign: 'center' }}>{MONTHS_PT[mes.m].slice(0, 3)} {mes.y}</span>
          <button onClick={nextMonth} style={{ background: T.surfaceAlt, border: 'none', borderRadius: 10, width: 30, height: 30, cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>›</button>
        </div>
      </div>

      <div style={{ padding: '12px 14px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Card pad={14}>
          <div style={{ fontSize: 10, fontWeight: 700, color: T.inkMuted, letterSpacing: 0.4 }}>SAIU</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 26, fontStyle: 'italic', color: T.coral, marginTop: 4 }}>{brl(gastos, false)}</div>
        </Card>
        <Card pad={14}>
          <div style={{ fontSize: 10, fontWeight: 700, color: T.inkMuted, letterSpacing: 0.4 }}>ENTROU</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 26, fontStyle: 'italic', color: T.primary, marginTop: 4 }}>{brl(receita, false)}</div>
        </Card>
      </div>

      {sortedCats.length > 0 && (
        <div style={{ padding: '14px 14px 0' }}>
          <SLabel>Por categoria</SLabel>
          <Card pad={4}>
            {sortedCats.map(([catId, val], i, arr) => {
              const cat = getCat(catId);
              return (
                <div key={catId} style={{ padding: '11px 14px', borderBottom: i < arr.length - 1 ? `0.5px solid ${T.line}` : 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                    <div style={{ width: 30, height: 30, borderRadius: 8, background: cat.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 }}>{cat.icon}</div>
                    <span style={{ flex: 1, fontSize: 13.5, fontWeight: 500 }}>{cat.label}</span>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{brl(val, false)}</span>
                    <span style={{ fontSize: 12, color: T.inkMuted }}>{Math.round((val / (gastos || 1)) * 100)}%</span>
                  </div>
                  <Bar value={val / (gastos || 1)} color={cat.color} />
                </div>
              );
            })}
          </Card>
        </div>
      )}

      <div style={{ padding: '14px 14px 0', display: 'flex', gap: 8 }}>
        <Btn variant="soft" full onClick={() => go('lancamento')}>⚡ Lançar</Btn>
        <Btn variant="soft" full onClick={() => go('importar')}>📂 Importar</Btn>
      </div>

      <div style={{ padding: '14px 14px 0' }}>
        <SLabel>Transações</SLabel>
        {txsMes.length === 0 ? (
          <Card pad={24} style={{ textAlign: 'center', color: T.inkMuted, fontSize: 14 }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>📭</div>
            Nenhuma transação neste mês
          </Card>
        ) : (
          <Card pad={4}>
            {txsMes.map((t, i, arr) => {
              const cat = getCat(t.cat);
              return (
                <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', borderBottom: i < arr.length - 1 ? `0.5px solid ${T.line}` : 'none' }}>
                  <div style={{ width: 34, height: 34, borderRadius: 10, background: cat.color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{cat.icon}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.desc}</div>
                    <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 1 }}>{t.date} · {cat.label}</div>
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: t.amount > 0 ? T.primary : T.ink, flexShrink: 0 }}>
                    {t.amount > 0 ? '+' : '−'} {brl(Math.abs(t.amount))}
                  </div>
                  <button onClick={() => deleteTx(t.id)} style={{ background: 'none', border: 'none', color: T.coral, cursor: 'pointer', fontSize: 16, padding: '0 0 0 4px', opacity: 0.6, flexShrink: 0 }}>×</button>
                </div>
              );
            })}
          </Card>
        )}
      </div>
      <div style={{ height: 16 }} />
    </div>
  );
}

// ─── SONHOS SCREEN ─────────────────────────────────────────
function ScreenSonhos({ state, setState }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ nome: '', emoji: '✈️', total: '', mensal: '' });

  const addDream = () => {
    if (!form.nome || !form.total) return;
    const d = { id: Date.now(), nome: form.nome, emoji: form.emoji, total: parseFloat(form.total), mensal: parseFloat(form.mensal) || 0, saved: 0, createdAt: new Date().toISOString().split('T')[0] };
    setState(s => { const updated = { ...s, dreams: [...s.dreams, d] }; saveState(updated); return updated; });
    setForm({ nome: '', emoji: '✈️', total: '', mensal: '' });
    setShowForm(false);
  };

  const addSaving = (id) => {
    const val = parseFloat(prompt('Quanto você guardou? (R$)') || '');
    if (!val || isNaN(val)) return;
    setState(s => { const updated = { ...s, dreams: s.dreams.map(d => d.id === id ? { ...d, saved: Math.min(d.saved + val, d.total) } : d) }; saveState(updated); return updated; });
  };

  const deleteDream = (id) => {
    if (!confirm('Remover esse sonho?')) return;
    setState(s => { const updated = { ...s, dreams: s.dreams.filter(d => d.id !== id) }; saveState(updated); return updated; });
  };

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '12px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: 30, fontStyle: 'italic', letterSpacing: -0.5 }}>Sonhos</div>
        <Btn variant="accent" onClick={() => setShowForm(s => !s)} style={{ fontSize: 13, padding: '8px 14px' }}>+ Novo</Btn>
      </div>

      {showForm && (
        <div style={{ padding: '12px 14px 0' }}>
          <Card pad={18} tint={T.primarySoft}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.primaryInk, marginBottom: 12 }}>Novo sonho</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
              <input value={form.emoji} onChange={e => setForm(f => ({ ...f, emoji: e.target.value }))} style={{ width: 52, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px', fontSize: 22, textAlign: 'center', fontFamily: BODY, outline: 'none' }} maxLength={2} />
              <input value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} placeholder="Nome do sonho" style={{ flex: 1, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 14px', fontSize: 14, fontFamily: BODY, outline: 'none', color: T.ink }} />
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input value={form.total} onChange={e => setForm(f => ({ ...f, total: e.target.value }))} type="number" placeholder="Valor total (R$)" style={{ flex: 1, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 14px', fontSize: 14, fontFamily: BODY, outline: 'none', color: T.ink }} />
              <input value={form.mensal} onChange={e => setForm(f => ({ ...f, mensal: e.target.value }))} type="number" placeholder="Guardar/mês" style={{ flex: 1, background: T.surface, border: `1px solid ${T.line}`, borderRadius: 10, padding: '10px 14px', fontSize: 14, fontFamily: BODY, outline: 'none', color: T.ink }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn variant="green" full onClick={addDream}>Salvar</Btn>
              <Btn variant="ghost" onClick={() => setShowForm(false)}>Cancelar</Btn>
            </div>
          </Card>
        </div>
      )}

      <div style={{ padding: '12px 14px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {state.dreams.length === 0 && !showForm && (
          <Card pad={28} style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 52, marginBottom: 10 }}>✨</div>
            <div style={{ fontFamily: DISPLAY, fontSize: 20, fontStyle: 'italic', marginBottom: 6 }}>Nenhum sonho ainda</div>
            <div style={{ fontSize: 13, color: T.inkSoft }}>Crie um pra a Lupi te ajudar a chegar lá.</div>
          </Card>
        )}
        {state.dreams.map(d => {
          const pct = d.saved / d.total;
          const falta = d.total - d.saved;
          const meses = d.mensal > 0 ? Math.ceil(falta / d.mensal) : null;
          return (
            <Card key={d.id} pad={0} style={{ overflow: 'hidden' }}>
              <div style={{ height: 80, background: `linear-gradient(135deg, ${T.primary}33, ${T.plum}33)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 44 }}>{d.emoji}</div>
              <div style={{ padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                  <div style={{ fontFamily: DISPLAY, fontSize: 20, fontStyle: 'italic' }}>{d.nome}</div>
                  {meses && <Tag color={T.primaryInk} bg={T.primarySoft}>{meses} meses</Tag>}
                </div>
                <Bar value={pct} color={T.primary} height={7} />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 9, fontSize: 13 }}>
                  <span style={{ fontWeight: 700 }}>{brl(d.saved, false)}</span>
                  <span style={{ color: T.inkMuted }}>de {brl(d.total, false)}</span>
                </div>
                {d.mensal > 0 && (
                  <div style={{ fontSize: 12, color: T.inkSoft, marginTop: 4 }}>
                    Guardando {brl(d.mensal, false)}/mês · faltam {brl(falta, false)}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <Btn variant="accent" style={{ flex: 1, fontSize: 13, padding: '9px' }} onClick={() => addSaving(d.id)}>+ Guardar</Btn>
                  <Btn variant="danger" style={{ fontSize: 13, padding: '9px 13px' }} onClick={() => deleteDream(d.id)}>×</Btn>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
      <div style={{ height: 16 }} />
    </div>
  );
}

// ─── LANÇAMENTO SCREEN ─────────────────────────────────────
function ScreenLancamento({ state, setState, go }) {
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState(null);
  const [tipo, setTipo] = useState('gasto'); // 'gasto' | 'receita'
  const [desc, setDesc] = useState('');
  const [done, setDone] = useState(false);

  const numpad = ['1','2','3','4','5','6','7','8','9',',','0','⌫'];
  const handleNum = k => {
    if (k === '⌫') { setAmount(p => p.slice(0, -1)); return; }
    if (k === ',' && amount.includes(',')) return;
    if (amount.split(',')[1]?.length >= 2) return;
    if (amount === '0') { setAmount(k === ',' ? '0,' : k); return; }
    setAmount(p => p + k);
  };

  const save = () => {
    if (!amount) return;
    const valor = parseFloat(amount.replace(',', '.'));
    if (isNaN(valor) || valor <= 0) return;
    const today = new Date().toISOString().split('T')[0];
    const catId = tipo === 'receita' ? 'receita' : (cat?.id || 'outros');
    const tx = { id: Date.now(), date: today, desc: desc || (cat?.label || 'Gasto'), amount: tipo === 'receita' ? valor : -valor, cat: catId, source: 'manual', confirmed: true };
    setState(s => { const updated = { ...s, txs: [...s.txs, tx] }; saveState(updated); return updated; });
    setDone(true);
    setTimeout(() => go('gastos'), 1000);
  };

  const catsFiltradas = tipo === 'gasto' ? CATS.filter(c => c.id !== 'receita') : [CATS.find(c => c.id === 'receita')];

  if (done) return (
    <div style={{ height: 500, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <div style={{ fontSize: 64 }}>🎉</div>
      <div style={{ fontFamily: DISPLAY, fontSize: 26, fontStyle: 'italic', color: T.primary }}>Registrado!</div>
    </div>
  );

  return (
    <div style={{ paddingBottom: 16 }}>
      <div style={{ padding: '12px 20px 0', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button onClick={() => go('gastos')} style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: T.surfaceAlt, fontSize: 18, cursor: 'pointer', color: T.ink, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>←</button>
        <div style={{ fontFamily: DISPLAY, fontSize: 24, fontStyle: 'italic' }}>Lançar</div>
      </div>

      {/* tipo toggle */}
      <div style={{ padding: '12px 14px 0' }}>
        <div style={{ display: 'flex', background: T.surfaceAlt, borderRadius: 14, padding: 3, gap: 3 }}>
          {['gasto','receita'].map(t => (
            <button key={t} onClick={() => { setTipo(t); setCat(null); }} style={{ flex: 1, padding: '10px', borderRadius: 11, border: 'none', background: tipo === t ? T.surface : 'transparent', color: tipo === t ? T.ink : T.inkMuted, fontFamily: BODY, fontWeight: 600, fontSize: 14, cursor: 'pointer', boxShadow: tipo === t ? T.shadow : 'none' }}>
              {t === 'gasto' ? '💸 Gasto' : '💰 Receita'}
            </button>
          ))}
        </div>
      </div>

      {/* valor */}
      <div style={{ padding: '16px 20px 8px', textAlign: 'center' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: amount ? (amount.length > 7 ? 48 : 60) : 52, fontStyle: 'italic', color: amount ? T.ink : T.inkMuted, minHeight: 68, lineHeight: 1.1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {amount ? `R$ ${amount}` : 'R$ 0'}
        </div>
      </div>

      {/* desc */}
      <div style={{ padding: '0 14px 10px' }}>
        <input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Descrição (opcional)..." style={{ width: '100%', background: T.surface, border: `1px solid ${T.line}`, borderRadius: 12, padding: '10px 14px', fontSize: 13.5, fontFamily: BODY, outline: 'none', color: T.ink }} />
      </div>

      {/* categorias */}
      {tipo === 'gasto' && (
        <div style={{ padding: '0 14px 12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {catsFiltradas.map(c => {
              const active = cat?.id === c.id;
              return (
                <button key={c.id} onClick={() => setCat(active ? null : c)} style={{ padding: '7px 12px', borderRadius: 10, border: 'none', background: active ? c.color : T.surfaceAlt, color: active ? '#fff' : T.ink, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: BODY, display: 'flex', alignItems: 'center', gap: 5, transform: active ? 'scale(1.04)' : 'scale(1)', transition: 'all 100ms' }}>
                  <span>{c.icon}</span> {c.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* numpad */}
      <div style={{ padding: '0 14px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {numpad.map(k => (
          <button key={k} onClick={() => handleNum(k)} style={{ height: 52, borderRadius: 14, border: 'none', background: k === '⌫' ? T.coralSoft : T.surface, color: k === '⌫' ? T.coral : T.ink, fontFamily: BODY, fontSize: 22, fontWeight: 500, cursor: 'pointer', boxShadow: T.shadow }}>
            {k}
          </button>
        ))}
      </div>

      <div style={{ padding: '12px 14px 0' }}>
        <Btn variant={amount ? 'green' : 'soft'} full onClick={save} disabled={!amount}>
          {amount ? `Salvar${cat ? ` · ${cat.icon} ${cat.label}` : ''}` : 'Digite o valor'}
        </Btn>
      </div>
    </div>
  );
}

// ─── EU SCREEN ─────────────────────────────────────────────
function ScreenEu({ state, setState }) {
  const totalTxs = state.txs.length;
  const totalImported = state.txs.filter(t => t.source === 'nubank' || t.source === 'importado').length;
  const meses = new Set(state.txs.map(t => t.date?.slice(0, 7))).size;

  const clearData = () => {
    if (!confirm('Apagar todos os dados? Isso não tem volta.')) return;
    const empty = { txs: [], budgets: {}, income: 0, dreams: [] };
    saveState(empty);
    setState(empty);
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'folga-backup.json'; a.click();
  };

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ padding: '12px 20px 14px' }}>
        <div style={{ fontFamily: DISPLAY, fontSize: 30, fontStyle: 'italic' }}>Meu perfil</div>
      </div>

      <div style={{ padding: '0 14px' }}>
        <Card pad={20} style={{ display: 'flex', gap: 14, alignItems: 'center', background: `linear-gradient(135deg, ${T.primary}, #156040)`, color: '#fff' }}>
          <Lupi size={56} mood="happy" />
          <div>
            <div style={{ fontFamily: DISPLAY, fontSize: 22, fontStyle: 'italic' }}>Lupi</div>
            <div style={{ fontSize: 13, opacity: 0.8, marginTop: 3 }}>{totalTxs} transações · {meses} meses · {totalImported} importadas</div>
          </div>
        </Card>
      </div>

      <div style={{ padding: '14px 14px 0' }}>
        <SLabel>Dados</SLabel>
        <Card pad={4}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: `0.5px solid ${T.line}`, cursor: 'pointer' }} onClick={exportData}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: T.skySoft, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>💾</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 500 }}>Exportar backup</div>
              <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 1 }}>Salva um arquivo JSON com tudo</div>
            </div>
            <span style={{ color: T.inkMuted }}>›</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', cursor: 'pointer' }} onClick={clearData}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: T.coralSoft, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>🗑️</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 500, color: T.coral }}>Apagar todos os dados</div>
              <div style={{ fontSize: 11, color: T.inkMuted, marginTop: 1 }}>Não tem volta</div>
            </div>
            <span style={{ color: T.inkMuted }}>›</span>
          </div>
        </Card>
      </div>

      <div style={{ padding: '14px 14px 0' }}>
        <Card pad={16} tint={T.surfaceAlt}>
          <div style={{ fontSize: 12, color: T.inkSoft, lineHeight: 1.7 }}>
            <strong>📌 Seus dados ficam salvos aqui no navegador.</strong> Se limpar o cache do navegador, perde tudo — por isso o backup acima existe. Para maior segurança, exporte uma vez por mês.
          </div>
        </Card>
      </div>
      <div style={{ height: 16 }} />
    </div>
  );
}

// ─── ROOT ──────────────────────────────────────────────────
export default function App() {
  const [state, setState] = useState(loadState);
  const [tab, setTab] = useState('home');
  const [route, setRoute] = useState('home');

  const go = (r) => {
    setRoute(r);
    if (['home','gastos','importar','sonhos','eu'].includes(r)) setTab(r);
  };

  const handleTab = (t) => { setTab(t); setRoute(t); };

  const pendingCount = 0; // sem open finance real por agora
  const showTab = ['home','gastos','importar','sonhos','eu'].includes(route);

  const screens = {
    home:      <ScreenHome state={state} go={go} />,
    gastos:    <ScreenGastos state={state} setState={setState} go={go} />,
    importar:  <ScreenImportar state={state} setState={setState} go={go} />,
    sonhos:    <ScreenSonhos state={state} setState={setState} />,
    lancamento:<ScreenLancamento state={state} setState={setState} go={go} />,
    eu:        <ScreenEu state={state} setState={setState} />,
  };

  return (
    <div style={{ minHeight: '100vh', background: '#DDD8CC', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px', fontFamily: BODY }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        input[type=range] { cursor: pointer; }
        ::-webkit-scrollbar { display: none; }
        button { -webkit-tap-highlight-color: transparent; }
      `}</style>
      <Phone>
        {screens[route] || screens.home}
        {showTab && <TabBar tab={tab} setTab={handleTab} pendingCount={pendingCount} />}
      </Phone>
    </div>
  );
}
