import { useState, useEffect, useMemo } from 'react';
import { X, Loader, Layers, Tag, FileText, Link2, AlignLeft, Search, Globe, AlertCircle, CheckCircle2 } from 'lucide-react';
import apiClient from '../../api/axios';
import { createExternalLog } from '../../api/services/admin';
import { useAuth } from '../../context/AuthContext';

/* ستايل موحّد لكل الحقول (بدون تكرار) */
const FIELD_CLS =
  'w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white ' +
  'placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 ' +
  'transition disabled:bg-gray-100 disabled:text-gray-400';

const LABEL_CLS = 'flex items-center gap-1.5 text-sm font-semibold text-gray-700 mb-1.5';

const AddExternalLogModal = ({ isOpen, onClose, onLogAdded }) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [formData, setFormData] = useState({
    project: '',
    log_type: '',
    sub_type: 'PENDING_DOCUMENTS',
    url: '',
    description: ''
  });

  // ✅ NEW: بحث داخل قائمة المشاريع + رسالة خطأ داخل النافذة
  const [projectSearch, setProjectSearch] = useState('');
  const [error, setError] = useState('');

  // ✅ فلترة الليسته حسب المستخدم:
  // التصميم (ناصر / نسرين / فهمي) → مشاريع التصميم فقط
  // الإشراف (زبادي) → مشاريع الإشراف فقط
  // (مشاريع BOTH تظهر للطرفين لأنها مشتركة بين الاتنين)
  const isDesignSide = ['GM', 'AGM', 'DESIGN_MGR'].includes(user?.role);
  const allowedScopes = isDesignSide ? ['DESIGN', 'BOTH'] : ['SUPERVISION', 'BOTH'];
  const visibleProjects = projects.filter((p) => allowedScopes.includes(p.scope));

  // ✅ NEW: تطبيق البحث على القائمة المتفلترة أصلاً (لا يمس صلاحية الظهور)
  const searchedProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return visibleProjects;
    return visibleProjects.filter((p) =>
      [p.project_no, p.application_no, p.name, p.client_name, p.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [visibleProjects, projectSearch]);

  // ✅ NEW: تصفير النموذج عند كل فتح (كان يحتفظ بقيم آخر عملية)
  useEffect(() => {
    if (!isOpen) return;
    setFormData({
      project: '',
      log_type: '',
      sub_type: 'PENDING_DOCUMENTS',
      url: '',
      description: ''
    });
    setProjectSearch('');
    setError('');
    setLoading(false);
  }, [isOpen]);

  // جلب كل المشاريع (كل الصفحات) مرة واحدة عند فتح النافذة
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      setProjectsLoading(true);
      try {
        let all = [];
        let next = 'projects/?page_size=100';
        while (next) {
          const res = await apiClient.get(next);
          all = all.concat(res.data?.results || []);
          next = res.data?.next || null;
        }
        if (!cancelled) setProjects(all);
      } catch {
        if (!cancelled) setProjects([]);
      } finally {
        if (!cancelled) setProjectsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    // ═══════════════════════════════════════════════════════════
    //  ✅ UPDATED: المشروع اختياري — لا نُرسل حقلاً فارغاً أبداً
    //     إرسال project: '' كان يسبب 400 من الباك-إند
    // ═══════════════════════════════════════════════════════════
    const payload = {
      log_type: (formData.log_type || '').trim(),
      sub_type: formData.sub_type,
      description: (formData.description || '').trim(),
    };
    if (formData.project) payload.project = Number(formData.project);
    if ((formData.url || '').trim()) payload.url = formData.url.trim();

    try {
      await createExternalLog(payload);
      onLogAdded();
      onClose();
    } catch (err) {
      console.error('Failed to create external log', err);
      const data = err.response?.data;
      let msg = data?.detail;
      if (!msg && data && typeof data === 'object') {
        const first = Object.values(data)[0];
        msg = Array.isArray(first) ? String(first[0]) : (typeof first === 'string' ? first : '');
      }
      if (!msg) msg = 'Failed to add external log.';
      setError(msg);
      alert(msg);
    } finally {
      setLoading(false);
    }
  };

  const selectedProject = visibleProjects.find((p) => String(p.id) === String(formData.project)) || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-gray-50">
          <h2 className="text-xl font-bold text-gray-800">Add External Log</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* ✅ NEW: رسالة خطأ واضحة داخل النافذة */}
          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {/* ✅ Project — الليسته متفلترة حسب المستخدم */}
          {/* ✅ UPDATED: اختيار المشروع اختياري وليس إجباري */}
          <div>
            <label className={LABEL_CLS}>
              <Layers size={15} className="text-blue-600" /> Project
              <span className="text-xs font-normal text-gray-500">(Optional)</span>
            </label>

            {/* ✅ NEW: بحث سريع داخل المشاريع */}
            <div className="relative mb-1.5">
              <Search className="absolute left-3 top-2.5 text-gray-400" size={14} />
              <input
                type="text"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Search projects by number, name, client or location..."
                disabled={projectsLoading}
                className="w-full pl-8 pr-3 py-2 border border-gray-200 rounded-lg text-xs bg-gray-50 text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300 transition disabled:bg-gray-100"
              />
            </div>

            <select
              name="project"
              value={formData.project}
              onChange={handleChange}
              disabled={projectsLoading}
              className={FIELD_CLS}
            >
              <option value="">
                {projectsLoading ? 'Loading projects…' : '— General (no project) —'}
              </option>
              {searchedProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.application_no || p.project_no} — {p.name}
                </option>
              ))}
              {!projectsLoading && searchedProjects.length === 0 && (
                <option value="" disabled>
                  {projectSearch ? 'No project matches your search' : 'No projects available'}
                </option>
              )}
            </select>

            {/* ✅ NEW: توضيح الحالة الحالية للاختيار */}
            {selectedProject ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                <CheckCircle2 size={12} />
                Linked to {selectedProject.application_no || selectedProject.project_no} — {selectedProject.name}
              </p>
            ) : (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                <Globe size={12} />
                Saved as a general record, not linked to any project.
              </p>
            )}
          </div>

          {/* Log Type */}
          <div>
            <label className={LABEL_CLS}>
              <Tag size={15} className="text-blue-600" /> Log Type
            </label>
            <input
              required
              type="text"
              name="log_type"
              value={formData.log_type}
              onChange={handleChange}
              className={FIELD_CLS}
              placeholder="e.g., Design Review, Contractor Update"
            />
          </div>

          {/* Sub Type */}
          <div>
            <label className={LABEL_CLS}>
              <FileText size={15} className="text-blue-600" /> Sub Type
            </label>
            <select
              name="sub_type"
              value={formData.sub_type}
              onChange={handleChange}
              className={FIELD_CLS}
            >
              <option value="PENDING_DOCUMENTS">Pending Documents</option>
              <option value="CRITICAL">Critical Issue</option>
            </select>
          </div>

          {/* URL */}
          <div>
            <label className={LABEL_CLS}>
              <Link2 size={15} className="text-blue-600" /> URL (Optional)
            </label>
            <input
              type="url"
              name="url"
              value={formData.url}
              onChange={handleChange}
              className={FIELD_CLS}
              placeholder="https://..."
            />
          </div>

          {/* Description */}
          <div>
            <label className={LABEL_CLS}>
              <AlignLeft size={15} className="text-blue-600" /> Description
            </label>
            <textarea
              required
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows="3"
              className={FIELD_CLS + ' resize-none'}
              placeholder="Enter details..."
            ></textarea>
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200 mt-6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-white bg-blue-700 rounded-lg hover:bg-blue-800 flex items-center disabled:opacity-70 transition"
            >
              {loading ? <Loader size={18} className="animate-spin mr-2" /> : null}
              {loading ? 'Saving...' : 'Save Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddExternalLogModal;
