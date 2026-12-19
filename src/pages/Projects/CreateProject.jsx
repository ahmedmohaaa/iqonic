import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { createProject, getProjects } from '../../api/services/projects';
import { getClients } from '../../api/services/clients';
import {
  getContractors, createContractor,
} from '../../api/services/contractors';
import {
  Building2, HardHat, Lock, Plus, UserPlus, Check,
  AlertTriangle, Calendar, Ruler, FileSignature, Search, X
} from 'lucide-react';

// ✅ NEW: استيراد المكونات الجديدة
import FloatingAddButton from '../../components/CreateProject/FloatingAddButton';
import StageDisciplineModal from '../../components/CreateProject/StageDisciplineModal';

/* ═══════════════════════════════════════════════════════════
   منطق القسم:
   - المدراء يرون كل الأقسام (DESIGN, SUPERVISION, BOTH)
   - سكرتيرة التصميم ترى (DESIGN, BOTH)
   - سكرتيرة الإشراف ترى (SUPERVISION, BOTH)
   ═══════════════════════════════════════════════════════════ */
const FREE_ROLES = ['GM', 'AGM', 'DESIGN_MGR', 'SUP_MGR', 'PM', 'MANAGER'];

export default function CreateProject() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isDeptSecretary =
    user?.role === 'SECRETARY' && ['Design', 'Supervision'].includes(user?.department);
  
  // تنظيف بيانات المستخدم لتجنب أخطاء حالة الأحرف (Case Sensitivity)
  const roleString = String(user?.role || user?.groups?.[0] || '').toUpperCase();
  const deptString = String(user?.department || '').toUpperCase();

  const isSecretary = roleString.includes('SECRETARY') || roleString.includes('سكرتير');
  const isDesignDept = deptString.includes('DESIGN') || deptString.includes('تصميم');
  const isSupDept = deptString.includes('SUP') || deptString.includes('إشراف');
  
  // ✅ NEW: تحديد إذا كان المستخدم سكرتيرة تصميم (لإظهار الـ FAB)
  const isDesignSecretary = isSecretary && isDesignDept;

  // تحديد الخيارات المتاحة بناءً على المستخدم
  const availableScopes = useMemo(() => {
    if (isSecretary) {
      if (isDesignDept) return ['DESIGN', 'BOTH'];
      if (isSupDept) return ['SUPERVISION', 'BOTH'];
    }
    // للمدراء أو في حال عدم وجود قسم محدد
    return ['DESIGN', 'SUPERVISION', 'BOTH'];
  }, [isSecretary, isDesignDept, isSupDept]);

  // تحديد القسم الافتراضي عند فتح الصفحة
  const initialScope = isSecretary && isSupDept ? 'SUPERVISION' : 'DESIGN';
  
  const [scope, setScope] = useState(initialScope);
  const [clients, setClients] = useState([]);
  const [contractors, setContractors] = useState([]);
  const [loading, setLoad] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  
  // ✅ حالة البحث في المقاولين
  const [contractorSearch, setContractorSearch] = useState('');
  
  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: حالة البحث في العملاء
  // ═══════════════════════════════════════════════════════════
  const [clientSearch, setClientSearch] = useState('');
  
  // ✅ NEW: حالة اختيارات الـ Stages والـ Disciplines
  const [stageDisciplines, setStageDisciplines] = useState([]);
  const [showDisciplineModal, setShowDisciplineModal] = useState(false);

  // وضع المقاول: existing | new
  const [contractorMode, setContractorMode] = useState('existing');

  const [f, setF] = useState({
    name: '', project_no: '', client: '', location: '',
    start_date: '', duration_days: '', priority: 'MEDIUM',
    building_type: 'Residential', floors: '', plot_area: '', bua: '',
    apartments: '', shops: '', parking: '', description: '', application_no: '', pin_no: '',
    // ══ الحقول الناقصة ══
    owner: '', supervision_consultant: '', permit_no: '', permit_date: '', permit_deadline: '',application_type: '', permit_status: 'NOT_ISSUED',
    // ═════════════════════
    // تصميم
    offer_status: 'NOT_SUBMITTED', contract_status: 'NOT_SUBMITTED',
    internal_design_review_required: false,
    // إشراف
    contractors: [], design_company: '', commencement_status: 'PENDING_AUTHORITY',
    newContractor: { name: '', contact_person: '', phone: '', email: '' },
  });

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF((p) => ({ ...p, [k]: v }));
  };
  const setNC = (k) => (e) =>
    setF((p) => ({ ...p, newContractor: { ...p.newContractor, [k]: e.target.value } }));

  // ✅ NEW: دوال إدارة الـ Modal
  const handleOpenDisciplineModal = () => {
    setShowDisciplineModal(true);
  };

  const handleCloseDisciplineModal = () => {
    setShowDisciplineModal(false);
  };

  const handleSaveDisciplines = (selection) => {
    setStageDisciplines(selection);
    setShowDisciplineModal(false);
  };

  // ═══════════════════════════════════════════════════════════
  //  ✅ FIX: فلترة حقيقية للمقاولين (إخفاء غير المطابقين)
  //     + بحث بالاسم / الشخص المسؤول / الهاتف / الإيميل
  //     + حماية من null (كانت تسبب انهيار القائمة بالكامل)
  // ═══════════════════════════════════════════════════════════
  const sortedContractors = useMemo(() => {
    const q = contractorSearch.trim().toLowerCase();
    if (!q) return contractors;
    return contractors.filter((c) => {
      const haystack = [c?.name, c?.contact_person, c?.phone, c?.email]
        .filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [contractors, contractorSearch]);

  // ✅ NEW: المقاولون المختارون (يظهرون كشرائح حتى لو خارج نتائج البحث)
  const selectedContractors = useMemo(
    () => contractors.filter((c) => f.contractors.includes(String(c.id))),
    [contractors, f.contractors]
  );

  // ✅ NEW: تبديل اختيار مقاول — يمنع التكرار ويحفظ الاختيارات المتعددة
  const toggleContractor = (id) => {
    const idStr = String(id);
    setF((p) => {
      const exists = p.contractors.includes(idStr);
      return {
        ...p,
        contractors: exists
          ? p.contractors.filter((x) => x !== idStr)
          : [...p.contractors, idStr],
      };
    });
  };

  // ═══════════════════════════════════════════════════════════
  //  ✅ FIX: فلترة حقيقية للعملاء (إخفاء غير المطابقين)
  // ═══════════════════════════════════════════════════════════
  const filteredClients = useMemo(() => {
    if (!clientSearch) return clients;
    const lowerSearch = clientSearch.toLowerCase();
    return clients.filter(c => 
      (c.name || '').toLowerCase().includes(lowerSearch) ||
      (c.phone || '').toLowerCase().includes(lowerSearch) ||
      (c.email || '').toLowerCase().includes(lowerSearch)
    );
  }, [clients, clientSearch]);

  useEffect(() => {
    Promise.all([getClients(), getContractors()])
      .then(([c, co]) => {
        setClients(c.data.results || c.data || []);
        setContractors(co.data.results || co.data || []);
      })
      .catch(() => setError('تعذّر تحميل القوائم.'))
      .finally(() => setLoad(false));
  }, []);

  const showDesign = scope === 'DESIGN' || scope === 'BOTH';
  const showSup = scope === 'SUPERVISION' || scope === 'BOTH';

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      // ✅ المقاولون لمشاريع الإشراف فقط (اختيار متعدد)
      let contractorIds = [...f.contractors];
      if (showSup && contractorMode === 'new') {
        if (!f.newContractor.name.trim()) throw new Error('اسم المقاول مطلوب.');
        const co = await createContractor(f.newContractor);
        contractorIds.push(String(co.data.id));
      }

      // ═══════════════════════════════════════════════════════
      //  ✅ FIX: تحويل كل الـ IDs إلى أرقام + إزالة التكرار
      //     (كانت تُرسل نصوصاً "5","7" — بعض الـ serializers ترفضها)
      // ═══════════════════════════════════════════════════════
      const numericContractorIds = [...new Set(
        contractorIds.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0)
      )];

      const payload = {
        name: f.name, project_no: f.project_no, scope,
        client: Number(f.client), location: f.location,
        description: f.description,
        start_date: f.start_date || null,
        duration_days: f.duration_days ? Number(f.duration_days) : 0,
        priority: f.priority,
        building_type: f.building_type,
        floors: f.floors ? Number(f.floors) : null, 
        plot_area: f.plot_area || null, 
        bua: f.bua || null,
        apartments: f.apartments ? Number(f.apartments) : 0,
        shops: f.shops ? Number(f.shops) : 0,
        parking: f.parking || null,
        application_no: f.application_no || null,
        pin_no: f.pin_no || null,
        // ══ الحقول الناقصة ══
        owner: f.owner || null,
        supervision_consultant: f.supervision_consultant || null,
        permit_no: f.permit_no || null,
        permit_date: f.permit_date || null,
        permit_deadline: f.permit_deadline || null,
        permit_status: f.permit_status,
        application_type: f.application_type || null,
        // ═════════════════════
        // ✅ NEW: إرسال اختيارات الـ Stages والـ Disciplines
        stage_disciplines: stageDisciplines,
        // ✅ المقاول لمشاريع الإشراف فقط
        // ✅ FIX: نُرسل contractors (الكل) + contractor (الأول للتوافق مع الـ FK)
        ...(showSup && numericContractorIds.length > 0 && {
          contractors: numericContractorIds,
          contractor: numericContractorIds[0],
        }),
        ...(showSup && {
          design_company: f.design_company || null,
          commencement_status: f.commencement_status,
          internal_design_review_required: f.internal_design_review_required,
        }),
      };

      await createProject(payload);
      navigate('/projects');
    } catch (err) {
      setError(err.response?.data?.detail || err.message || 'Unable to create the project..');
    } finally { setBusy(false); }
  };

  const activeTone = showSup && !showDesign ? 'amber' : showDesign && !showSup ? 'sky' : 'both';

  // ✅ معاينة End Date = Start + Duration (الحفظ الفعلي يتم في الباك-إند)
  const computedEndDate = (() => {
    if (!f.start_date || !Number(f.duration_days)) return '';
    const d = new Date(f.start_date + 'T00:00:00');
    d.setDate(d.getDate() + Number(f.duration_days));
    return d.toISOString().slice(0, 10);
  })();

  return (
    <div className="cp-root">
      <style>{CSS}</style>
      <div className="cp-ambient" aria-hidden />

      <header className="cp-head cp-rv">
        <div>
          <span className="cp-kicker">NEW PROJECT · Create New Project</span>
          <h1 className="cp-title">New Project</h1>
          <p className="cp-sub">
            {isSecretary
              ? `You are registering as a ${isDesignDept ? 'Design' : 'Supervision'} secretary — you can choose your department or a shared project (Both).`
              : 'Select the project scope to display the relevant fields.'}
          </p>
        </div>
      </header>

      {/* مؤشّر القسم النشط */}
      <div className="cp-scope cp-rv">
        <div className="cp-scope-pick">
          {availableScopes.map((s) => (
            <button
              key={s} type="button"
              className={`cp-scope-btn ${scope === s ? 'on' : ''} t-${s === 'DESIGN' ? 'sky' : s === 'SUPERVISION' ? 'amber' : 'both'}`}
              onClick={() => setScope(s)}
            >
              {s === 'DESIGN' ? 'Design' : s === 'SUPERVISION' ? 'Supervision' : 'Shared (Both)'}
            </button>
          ))}
        </div>

        <div className={`cp-dept-cards ${activeTone}`}>
          <DeptCard tone="sky" Icon={Building2} label="Design" active={showDesign} hint="Offer · Contract" />
          <DeptCard tone="amber" Icon={HardHat} label="Supervision" active={showSup} hint="Contractor · Design Company · Commencement · Internal Review" />
        </div>
      </div>

      {/* ✅ NEW: ملخص الاختيارات الحالية (يظهر لسكرتيرة التصميم فقط) */}
      {isDesignSecretary && showDesign && stageDisciplines.length > 0 && (
        <div className="cp-rv" style={{
          marginTop: '16px',
          padding: '12px 16px',
          background: 'rgba(2, 132, 199, 0.05)',
          border: '1px solid rgba(2, 132, 199, 0.3)',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#0284c7' }}>
            ✓ {stageDisciplines.length} discipline(s) configured
          </span>
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            Stages: {[...new Set(stageDisciplines.map(i => i.stage))].join(', ')}
          </span>
          <button
            type="button"
            onClick={handleOpenDisciplineModal}
            style={{
              marginLeft: 'auto',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 600,
              background: '#0284c7',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer',
            }}
          >
            Edit
          </button>
        </div>
      )}

      {error && (
        <div className="cp-err cp-rv"><AlertTriangle size={16} /> {error}</div>
      )}

      <form onSubmit={submit} className="cp-form">
        {/* ── مشترك دائماً ── */}
        <section className="cp-block cp-rv">
          <h2 className="cp-block-h"><span className="cp-num">01</span> Basic Information</h2>
          <div className="cp-grid">
            <Field label="Description">
              <textarea value={f.description} onChange={set('description')} rows={2} placeholder="Proposed (B+G+3+PH) Residential Building" />
            </Field>
            <Field label="Project Name *"><input required value={f.name} onChange={set('name')} /></Field>
            <Field label="Project Number *"><input required value={f.project_no} onChange={set('project_no')} /></Field>
            
            {/* ═══════════════════════════════════════════════════════════
                ✅ FIXED: Client Field with Real Search (Filter + Hide)
                ═══════════════════════════════════════════════════════════ */}
            <Field label="Client *">
              {/* ✅ شريط البحث فوق قائمة العملاء */}
              <div className="cp-search-wrap" style={{ marginBottom: '8px' }}>
                <Search size={16} className="cp-search-icon" />
                <input 
                  type="text" 
                  placeholder="Search clients by name, phone, or email..." 
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="cp-search-input"
                />
              </div>
              
              {/* ✅ قائمة العملاء مع فلترة حقيقية (إخفاء غير المطابقين) */}
              <select required value={f.client} onChange={set('client')}>
                <option value="">— Select —</option>
                {filteredClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
                {clientSearch && filteredClients.length === 0 && (
                  <option value="" disabled>No clients found</option>
                )}
              </select>
            </Field>
            
            <Field label="Location"><input value={f.location} onChange={set('location')} /></Field>
            <Field label="Start Date"><input type="date" value={f.start_date} onChange={set('start_date')} /></Field>
            <Field label="Duration (Days)"><input type="number" value={f.duration_days} onChange={set('duration_days')} /></Field>
            <Field label="Application Type">
              <select value={f.application_type} onChange={set('application_type')}>
                <option value="">— Select —</option>
                <option value="NEW_PERMIT">New Permit</option>
                <option value="MODIFICATION_PERMIT">Modification Permit</option>
                <option value="COMPLETION_CERTIFICATE">Completion Certificate</option>
                <option value="MAINTENANCE_DEMOLITION">Maintenance and Demolition</option>
              </select>
            </Field>

            <Field label="End Date (Auto)">
              <input type="date" value={computedEndDate} readOnly
                style={{ background: '#f1f5f9', color: '#334155', fontWeight: 600 }} />
            </Field>

            <Field label="Priority">
              <select value={f.priority} onChange={set('priority')}>
                <option value="URGENT">Urgent</option><option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option><option value="LOW">Low</option>
              </select>
            </Field>
            <Field label="Building Type"><input value={f.building_type} onChange={set('building_type')} /></Field>
            <Field label="Floors"><input type="number" value={f.floors} onChange={set('floors')} /></Field>
            <Field label="Plot Area"><input value={f.plot_area} onChange={set('plot_area')} /></Field>
            <Field label="BUA (M²)"><input value={f.bua} onChange={set('bua')} /></Field>
            <Field label="Apartments"><input type="number" value={f.apartments} onChange={set('apartments')} /></Field>
            <Field label="Shops"><input type="number" value={f.shops} onChange={set('shops')} /></Field>
            <Field label="Parking"><input value={f.parking} onChange={set('parking')} /></Field>
            <Field label="Application No."><input value={f.application_no} onChange={set('application_no')} placeholder="N/2026/XXXXXXX" /></Field>
            <Field label="PIN No."><input value={f.pin_no} onChange={set('pin_no')} /></Field>
            {/* ══ الحقول الناقصة ══ */}
            <Field label="Owner"><input value={f.owner} onChange={set('owner')} /></Field>
            <Field label="Supervision Consultant"><input value={f.supervision_consultant} onChange={set('supervision_consultant')} /></Field>
            <Field label="Permit No."><input value={f.permit_no} onChange={set('permit_no')} /></Field>
            <Field label="Permit Date"><input type="date" value={f.permit_date} onChange={set('permit_date')} /></Field>
            <Field label="Permit Deadline"><input type="date" value={f.permit_deadline} onChange={set('permit_deadline')} /></Field>
            <Field label="Permit Status">
              <select value={f.permit_status} onChange={set('permit_status')}>
                <option value="NOT_ISSUED">Not Issued</option>
                <option value="PENDING_AUTHORITY">Pending Authority</option>
                <option value="ISSUED">Approved/Issued</option>
              </select>
            </Field>
            {/* ═════════════════════ */}
          </div>
        </section>

        {/* ── حقول الإشراف والمقاولين ── */}
        {showSup && (
          <section className="cp-block cp-block--amber cp-rv">
            <h2 className="cp-block-h t-amber"><HardHat size={16} /><span className="cp-num">02</span> Supervision Details & Contractors</h2>

            <div className="cp-grid">
              {/* ✅ اختيار المقاولين (Checkboxes + Search) */}
              <div className="cp-contractor" style={{ gridColumn: '1 / -1' }}>
                <div className="cp-mode">
                  <button type="button" className={contractorMode === 'existing' ? 'on' : ''}
                    onClick={() => setContractorMode('existing')}>Registered Contractors</button>
                  <button type="button" className={contractorMode === 'new' ? 'on' : ''}
                    onClick={() => setContractorMode('new')}><UserPlus size={14} /> New Contractor</button>
                </div>
                
                {contractorMode === 'existing' ? (
                  <div className="cp-contractor-select">
                    <div className="cp-search-wrap">
                      <Search size={16} className="cp-search-icon" />
                      <input 
                        type="text" 
                        placeholder="Search contractors by name, contact, phone or email..." 
                        value={contractorSearch}
                        onChange={(e) => setContractorSearch(e.target.value)}
                        className="cp-search-input"
                      />
                      {/* ✅ NEW: زر مسح البحث */}
                      {contractorSearch && (
                        <button type="button" className="cp-search-clear"
                          onClick={() => setContractorSearch('')} title="Clear search">
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {/* ✅ NEW: عدّاد المختارين + مسح الكل */}
                    <div className="cp-selected-bar">
                      <span className="cp-selected-count">
                        {f.contractors.length} contractor{f.contractors.length !== 1 ? 's' : ''} selected
                        <em>· {sortedContractors.length} shown</em>
                      </span>
                      {f.contractors.length > 0 && (
                        <button type="button" className="cp-clear-all"
                          onClick={() => setF((p) => ({ ...p, contractors: [] }))}>
                          Clear all
                        </button>
                      )}
                    </div>

                    {/* ✅ NEW: شرائح المختارين — تبقى ظاهرة حتى لو خارج نتائج البحث */}
                    {selectedContractors.length > 0 && (
                      <div className="cp-chips">
                        {selectedContractors.map((c) => (
                          <span key={c.id} className="cp-chip">
                            {c.name || `#${c.id}`}
                            <button type="button" onClick={() => toggleContractor(c.id)} title="Remove">
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="cp-checkbox-list">
                      {sortedContractors.map((c) => {
                        const idStr = String(c.id);
                        const isChecked = f.contractors.includes(idStr);
                        return (
                          <label key={c.id} className={`cp-checkbox-item ${isChecked ? 'checked' : ''}`}>
                            <input 
                              type="checkbox" 
                              checked={isChecked}
                              onChange={() => toggleContractor(c.id)}
                            />
                            <span>{c.name || `#${c.id}`}</span>
                          </label>
                        );
                      })}
                      {sortedContractors.length === 0 && (
                        <p className="cp-no-results">
                          {contractorSearch ? 'No contractors match your search.' : 'No contractors found.'}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="cp-new-co">
                    <Field label="Contractor Name *"><input value={f.newContractor.name} onChange={setNC('name')} /></Field>
                    <Field label="Contact Person"><input value={f.newContractor.contact_person} onChange={setNC('contact_person')} /></Field>
                    <Field label="Phone"><input value={f.newContractor.phone} onChange={setNC('phone')} /></Field>
                    <Field label="Email"><input type="email" value={f.newContractor.email} onChange={setNC('email')} /></Field>
                  </div>
                )}
              </div>

              <Field label="Design Company">
                <input value={f.design_company} onChange={set('design_company')}
                  placeholder="Name of the company that designed the project" />
              </Field>
              <Field label="Commencement Permit">
                <select value={f.commencement_status} onChange={set('commencement_status')}>
                  <option value="PENDING_AUTHORITY">Pending Authority</option>
                  <option value="ISSUED">Approved/Issued</option>
                </select>
              </Field>
              <label className="cp-check">
                <input type="checkbox" checked={f.internal_design_review_required}
                  onChange={set('internal_design_review_required')} />
                <span>Internal Design Review Required</span>
              </label>
            </div>
          </section>
        )}

        <div className="cp-foot cp-rv">
          <button type="button" className="cp-ghost" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" disabled={busy} className="cp-save">
            {busy ? 'Creating…' : <><Check size={16} /> Create Project</>}
          </button>
        </div>
      </form>

      {/* ═══════════════════════════════════════════════════════════
          ✅ NEW: Floating Action Button (FAB) — لسكرتيرة التصميم فقط
          ═══════════════════════════════════════════════════════════ */}
      {isDesignSecretary && showDesign && (
        <FloatingAddButton
          onClick={handleOpenDisciplineModal}
          selectedCount={stageDisciplines.length}
          disabled={busy}
        />
      )}

      {/* ═══════════════════════════════════════════════════════════
          ✅ NEW: Stage & Discipline Selection Modal
          ═══════════════════════════════════════════════════════════ */}
      <StageDisciplineModal
        isOpen={showDisciplineModal}
        onClose={handleCloseDisciplineModal}
        selectedItems={stageDisciplines}
        onSave={handleSaveDisciplines}
      />
    </div>
  );
}

export function Field({ label, children }) {
  return <label className="cp-field"><span>{label}</span>{children}</label>;
}

export function DeptCard({ tone, Icon, label, active, hint }) {
  return (
    <div className={`cp-dept t-${tone} ${active ? 'live' : 'dim'}`}>
      <Icon size={18} />
      <div>
        <b>{label}</b>
        <span>{active ? hint : 'Not enabled for this scope'}</span>
      </div>
      {active && <i className="cp-pulse" />}
    </div>
  );
}

export const CSS = `@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=JetBrains+Mono:wght@500;700&display=swap');

.cp-root{
  --ink: #ffffff; 
  --ink2: #ffffff; 
  --line: #e2e8f0; 
  --paper: #0f172a; 
  --mut: #64748b;
  --sky: #0284c7; 
  --amber: #d97706; 
  --emerald: #059669; 
  --rose: #dc2626;
  position:relative; min-height:100vh; color:var(--paper);
  font-family:'IBM Plex Sans Arabic','Space Grotesk',sans-serif;
  padding:30px clamp(16px,4vw,46px) 70px;
  background: linear-gradient(180deg, #f8fafc, #f1f5f9);
}

.cp-ambient{ position:absolute; inset:0; pointer-events:none;
  background:
    radial-gradient(55% 42% at 92% -6%, rgba(217,119,6,.06), transparent 60%),
    radial-gradient(50% 40% at -4% 104%, rgba(2,132,199,.06), transparent 60%),
    linear-gradient(rgba(2,132,199,.03) 1px,transparent 1px),
    linear-gradient(90deg,rgba(2,132,199,.03) 1px,transparent 1px);
  background-size:auto,auto,44px 44px,44px 44px;
  -webkit-mask-image:radial-gradient(120% 100% at 50% 0%,#000,transparent 86%);
          mask-image:radial-gradient(120% 100% at 50% 0%,#000,transparent 86%);
}
.cp-root>*{ position:relative; }
.cp-rv{ opacity:0; transform:translateY(14px); animation:cp-rise .6s cubic-bezier(.2,.7,.2,1) forwards; }
@keyframes cp-rise{ to{ opacity:1; transform:none; } }

.cp-head{ display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; }
.cp-kicker{ font-family:'Space Grotesk'; font-size:11px; letter-spacing:.3em; color:var(--amber); }
.cp-title{ font-family:'Space Grotesk','IBM Plex Sans Arabic'; font-size:clamp(30px,5vw,50px); font-weight:700; line-height:1; margin:6px 0 6px; letter-spacing:-.02em; color:#0f172a; }
.cp-sub{ color:var(--mut); font-size:13.5px; max-width:52ch; margin:0; line-height:1.6; }

.cp-scope{ margin-top:22px; }
.cp-scope-pick{ display:inline-flex; gap:6px; background:#f1f5f9; border:1px solid var(--line); padding:5px; border-radius:12px; }
.cp-scope-btn{ border:none; background:transparent; color:var(--mut); font-family:inherit; font-weight:600;
  font-size:13px; padding:8px 18px; border-radius:9px; cursor:pointer; transition:.2s; }
.cp-scope-btn:hover{ color:var(--paper); }
.cp-scope-btn.on{ background:#ffffff; box-shadow:0 1px 3px rgba(0,0,0,.05); }
.cp-scope-btn.on.t-sky{ color:var(--sky); }
.cp-scope-btn.on.t-amber{ color:var(--amber); }
.cp-scope-btn.on.t-both{ color:var(--emerald); }

.cp-dept-cards{ display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:16px; }
.cp-dept{ position:relative; display:flex; align-items:center; gap:13px; padding:16px 18px;
  border:1px solid var(--line); border-radius:14px; background:var(--ink2); transition:.3s; overflow:hidden; box-shadow:0 2px 4px rgba(0,0,0,.02); }
.cp-dept>svg{ flex:none; }
.cp-dept b{ display:block; font-size:15px; color:var(--paper); }
.cp-dept span{ font-size:11.5px; color:var(--mut); }
.cp-dept.t-sky.live{ border-color:rgba(2,132,199,.4); background:rgba(2,132,199,.02); } .cp-dept.t-sky.live>svg{ color:var(--sky); }
.cp-dept.t-amber.live{ border-color:rgba(217,119,6,.4); background:rgba(217,119,6,.02); } .cp-dept.t-amber.live>svg{ color:var(--amber); }
.cp-dept.dim{ opacity:.6; filter:grayscale(1); background:#f8fafc; box-shadow:none; }
.cp-pulse{ position:absolute; top:14px; inset-inline-end:14px; width:9px; height:9px; border-radius:50%; background:var(--emerald); }
.cp-pulse::after{ content:""; position:absolute; inset:-4px; border-radius:50%; background:var(--emerald); opacity:.4; animation:cp-ping 1.8s infinite; }
@keyframes cp-ping{ 70%,100%{ transform:scale(2.4); opacity:0; } }

.cp-err{ display:flex; align-items:center; gap:8px; margin-top:16px; color:var(--rose);
  background:rgba(220,38,38,.05); border:1px solid rgba(220,38,38,.2); border-radius:11px; padding:11px 14px; font-size:13px; font-weight:500; }

.cp-form{ margin-top:22px; display:flex; flex-direction:column; gap:18px; }
.cp-block{ background:var(--ink2); border:1px solid var(--line); border-radius:16px; padding:22px; box-shadow:0 4px 6px -1px rgba(0,0,0,.03); }
.cp-block--sky{ border-inline-start:4px solid var(--sky); }
.cp-block--amber{ border-inline-start:4px solid var(--amber); }
.cp-block-h{ display:flex; align-items:center; gap:9px; font-family:'Space Grotesk','IBM Plex Sans Arabic';
  font-size:17px; font-weight:600; margin-bottom:18px; }
.cp-block-h.t-sky{ color:var(--sky); } .cp-block-h.t-amber{ color:var(--amber); }
.cp-num{ font-family:'JetBrains Mono'; font-size:12px; color:var(--mut); background:#f1f5f9; border:1px solid #e2e8f0;
  padding:2px 8px; border-radius:7px; }

.cp-grid{ display:grid; grid-template-columns:repeat(auto-fill,minmax(220px,1fr)); gap:16px; }
.cp-field{ display:flex; flex-direction:column; gap:6px; }
.cp-field>span{ font-size:12px; font-weight:500; color:#475569; }
.cp-field input,.cp-field select, .cp-field textarea{ background:var(--ink); border:1px solid #cbd5e1; border-radius:10px;
  padding:10px 12px; color:var(--paper); font-family:inherit; font-size:13.5px; outline:none; transition:.2s; box-shadow:inset 0 1px 2px rgba(0,0,0,.02); }
.cp-field input:focus,.cp-field select:focus, .cp-field textarea:focus{ border-color:var(--sky); box-shadow:0 0 0 3px rgba(2,132,199,.15); }
.cp-field input::placeholder, .cp-field textarea::placeholder { color: #94a3b8; }
.cp-check{ display:flex; align-items:center; gap:9px; font-size:13px; font-weight:500; color:var(--paper);
  grid-column:1/-1; padding:6px 0; cursor:pointer; }
.cp-check input{ width:17px; height:17px; accent-color:var(--sky); cursor:pointer; }

.cp-contractor{ 
  margin-top:16px; 
  padding-top:18px; 
  grid-column: 1 / -1; 
}
.cp-new-co{ 
  display:grid; 
  grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); 
  gap:14px; 
  background:#fafafa; 
  padding:16px; 
  border-radius:12px; 
  border:1px solid #e2e8f0; 
}
.cp-mode{ display:inline-flex; gap:5px; background:#f1f5f9; border:1px solid var(--line); padding:4px; border-radius:10px; margin-bottom:16px; }
.cp-mode button{ display:inline-flex; align-items:center; gap:6px; border:none; background:transparent; color:var(--mut);
  font-family:inherit; font-weight:600; font-size:12.5px; padding:7px 14px; border-radius:8px; cursor:pointer; transition:.2s; }
.cp-mode button:hover{ color:var(--paper); }
.cp-mode button.on{ background:#ffffff; color:var(--amber); box-shadow:0 1px 3px rgba(0,0,0,.05); }

/* ✅ Search & Checkbox List Styles */
.cp-contractor-select {
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #fafafa;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
}
.cp-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.cp-search-icon {
  position: absolute;
  left: 12px;
  color: #94a3b8;
  pointer-events: none;
}
.cp-search-input {
  width: 100%;
  padding: 10px 12px 10px 36px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 13.5px;
  color: #0f172a;
  background: #ffffff;
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.cp-search-input:focus {
  border-color: #d97706;
  box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.15);
}
.cp-checkbox-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
  max-height: 250px;
  overflow-y: auto;
  padding: 4px;
}
.cp-checkbox-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
  font-size: 13.5px;
  font-weight: 500;
  color: #334155;
}
.cp-checkbox-item:hover {
  border-color: #d97706;
  background: #fffbeb;
}
.cp-checkbox-item.checked {
  border-color: #d97706;
  background: #fef3c7;
  color: #92400e;
  font-weight: 600;
}
.cp-checkbox-item input[type="checkbox"] {
  width: 16px;
  height: 16px;
  accent-color: #d97706;
  cursor: pointer;
  margin: 0;
}
.cp-no-results {
  grid-column: 1 / -1;
  text-align: center;
  color: #94a3b8;
  font-size: 13px;
  padding: 20px 0;
}

/* ═══════════════════════════════════════════════════════════
   ✅ NEW: زر مسح البحث + عدّاد المختارين + شرائح المقاولين
   ═══════════════════════════════════════════════════════════ */
.cp-search-clear{
  position:absolute; right:10px; display:grid; place-items:center;
  width:24px; height:24px; border:none; border-radius:6px;
  background:#f1f5f9; color:#64748b; cursor:pointer; transition:.2s;
}
.cp-search-clear:hover{ background:#fee2e2; color:#dc2626; }

.cp-selected-bar{
  display:flex; align-items:center; justify-content:space-between;
  gap:10px; flex-wrap:wrap;
}
.cp-selected-count{
  font-size:12.5px; font-weight:700; color:#92400e;
  background:#fef3c7; border:1px solid #fcd34d;
  padding:4px 11px; border-radius:99px;
}
.cp-selected-count em{ font-style:normal; font-weight:500; color:#a16207; margin-inline-start:6px; }
.cp-clear-all{
  border:1px solid #fecaca; background:#fff; color:#dc2626;
  font-family:inherit; font-size:11.5px; font-weight:600;
  padding:4px 11px; border-radius:8px; cursor:pointer; transition:.2s;
}
.cp-clear-all:hover{ background:#fee2e2; }

.cp-chips{ display:flex; flex-wrap:wrap; gap:7px; }
.cp-chip{
  display:inline-flex; align-items:center; gap:6px;
  background:#fff; border:1px solid #d97706; color:#92400e;
  font-size:12px; font-weight:600; padding:4px 6px 4px 11px; border-radius:99px;
}
.cp-chip button{
  display:grid; place-items:center; width:17px; height:17px;
  border:none; border-radius:50%; background:#fef3c7; color:#92400e;
  cursor:pointer; transition:.2s;
}
.cp-chip button:hover{ background:#dc2626; color:#fff; }

.cp-foot{ display:flex; justify-content:flex-end; gap:12px; }
.cp-ghost{ border:1px solid #cbd5e1; background:#ffffff; color:#334155; border-radius:11px;
  padding:11px 22px; font-family:inherit; font-weight:600; cursor:pointer; transition:.2s; box-shadow:0 1px 2px rgba(0,0,0,.03); }
.cp-ghost:hover{ color:var(--paper); border-color:#94a3b8; background:#f8fafc; }
.cp-save{ display:inline-flex; align-items:center; gap:8px; border:none; background:var(--emerald); color:#ffffff;
  border-radius:11px; padding:11px 26px; font-family:inherit; font-weight:600; font-size:14px; cursor:pointer; transition:.2s; box-shadow:0 2px 4px rgba(5,150,105,.2); }
.cp-save:hover{ filter:brightness(1.05); transform:translateY(-1px); box-shadow:0 4px 6px rgba(5,150,105,.3); }
.cp-save:disabled{ opacity:.6; cursor:not-allowed; transform:none; filter:grayscale(0.5); box-shadow:none; }
`;
