import { useState, useEffect } from 'react';
import { showChangeOrderInAllTasks } from './taskPermissions';
import { getAllTasks } from '../../api/services/tasks';
import { useAuth } from '../../context/AuthContext';
import { Link } from 'react-router-dom';
import { 
  ListTodo, Search, Filter, Loader, Plus, 
  AlertCircle, CheckCircle, Clock, PauseCircle,
  User, Calendar, Flag, GitBranch, HardHat
} from 'lucide-react';
// import PriorityDragDrop from './components/PriorityDragDrop'; // مفعل إذا احتجته

/* ═══════════════════════════════════════════════════════════
   ✅ NEW: قارئ مهام الإشراف فقط
     	zبادي (ahmed.zabady) + مديرو الإشراف (SUP_MGR)
     	يرى مهام مشاريع SUPERVISION + BOTH فقط
     	↳ لإضافة PM: أضف 'PM' إلى SUPERVISION_ONLY_ROLES
     	↳ لإلغاء القيد عن المديرين: احذف 'SUP_MGR' من القائمة
   ═══════════════════════════════════════════════════════════ */
const SUPERVISION_ONLY_USERNAMES = ['ahmed.zabady'];
const SUPERVISION_ONLY_ROLES = ['SUP_MGR'];
const SUPERVISION_SCOPES = ['SUPERVISION', 'BOTH'];

/** يجلب كل صفحات المهام (للفلترة المحلية الدقيقة مع ترقيم صحيح) */
const fetchAllTaskPages = async (baseParams) => {
  let all = [];
  let page = 1;
  let hasNext = true;
  while (hasNext && page <= 25) {           // سقف أمان: 2500 مهمة
    const res = await getAllTasks({ ...baseParams, page, page_size: 100 });
    const data = res?.data;
    if (Array.isArray(data)) { all = all.concat(data); break; }
    all = all.concat(data?.results || []);
    hasNext = Boolean(data?.next);
    page += 1;
  }
  return all;
};

const AllTasks = () => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: '',
    project: '',
    assigned_to: '',
    status: '',
    priority: '',
    stage: '',
    is_on_hold: '',
    department: '',
  });
  const [showFilters, setShowFilters] = useState(false);
  const [pagination, setPagination] = useState({ count: 0, next: null, previous: null });
  const [currentPage, setCurrentPage] = useState(1);

  const canManage = !!user;

  // ✅ NEW: هل هذا المستخدم مقيّد بمهام الإشراف؟
  const isSupervisionOnlyViewer =
    SUPERVISION_ONLY_USERNAMES.includes(user?.username) ||
    SUPERVISION_ONLY_ROLES.includes(user?.role);

  useEffect(() => {
    fetchTasks();
  }, [filters, currentPage]);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      // ✅ نفس الفلاتر الأصلية حرفياً — بدون page/page_size
      const baseParams = {};
      if (filters.search) baseParams.search = filters.search;
      if (filters.project) baseParams.project = filters.project;
      if (filters.assigned_to) baseParams.assigned_to = filters.assigned_to;
      if (filters.status) baseParams.status = filters.status;
      if (filters.priority) baseParams.priority = filters.priority;
      if (filters.stage) baseParams.stage = filters.stage;
      if (filters.is_on_hold) baseParams.is_on_hold = filters.is_on_hold;
      if (filters.department) baseParams.department = filters.department;

      // ═══════════════════════════════════════════════════════
      //  ✅ NEW: مسار زبادي — فلترة محلية + ترقيم محلي دقيق
      //     (لا يعتمد على أي تعديل باك-إند)
      // ═══════════════════════════════════════════════════════
      if (isSupervisionOnlyViewer) {
        const pool = await fetchAllTaskPages(baseParams);
        const filtered = pool.filter((t) => SUPERVISION_SCOPES.includes(t?.scope));
        const start = (currentPage - 1) * 20;
        const slice = filtered.slice(start, start + 20);
        setTasks(slice);
        setPagination({
          count: filtered.length,
          next: start + 20 < filtered.length ? 'local' : null,
          previous: currentPage > 1 ? 'local' : null,
        });
        return;
      }

      // ═══ المسار الأصلي كما هو لباقي المستخدمين ═══
      const params = { ...baseParams, page: currentPage, page_size: 20 };
      const res = await getAllTasks(params);
      setTasks(res.data.results || res.data);
      setPagination({
        count: res.data.count || 0,
        next: res.data.next,
        previous: res.data.previous,
      });
    } catch (err) {
      console.error('Failed to fetch tasks', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (name, value) => {
    setFilters(prev => ({ ...prev, [name]: value }));
    setCurrentPage(1);
  };

  const getStatusColor = (status) => {
    const colors = {
      UNCHARTED: 'bg-gray-100 text-gray-800',
      UNDER_STUDY: 'bg-blue-100 text-blue-800',
      COMMENT: 'bg-yellow-100 text-yellow-800',
      ON_GOING: 'bg-indigo-100 text-indigo-800',
      COMPLETED: 'bg-green-100 text-green-800',
      APPROVED: 'bg-purple-100 text-purple-800',
    };
    return colors[status] || 'bg-gray-100';
  };

  const getPriorityColor = (priority) => {
    const colors = {
      URGENT: 'text-red-600',
      HIGH: 'text-orange-600',
      MEDIUM: 'text-yellow-600',
      LOW: 'text-green-600',
    };
    return colors[priority] || 'text-gray-600';
  };

  const getStatusIcon = (status) => {
    if (status === 'COMPLETED' || status === 'APPROVED') return <CheckCircle size={14} />;
    if (status === 'ON_GOING') return <Clock size={14} />;
    return <AlertCircle size={14} />;
  };

  const isUpdated = (task) => {
    if (!task.updated_at || !task.created_at) return false;
    return new Date(task.updated_at).getTime() !== new Date(task.created_at).getTime();
  };

  // ✅ دالة مساعدة لتنسيق التاريخ بشكل واضح
  const formatDate = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  // ✅ دالة مساعدة لفحص ما إذا كان التاريخ متأخراً (End Date < Today)
  const isOverdue = (dateStr) => {
    if (!dateStr) return false;
    try {
      const end = new Date(dateStr);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return end < today;
    } catch {
      return false;
    }
  };

  // ✅ جديد: تحديد صلاحية ظهور زر Update (السينيور + المدراء + منطق Change Order الأصلي)
  const canEditTaskInList = (task) => {
    if (!user) return false;

    // 1) المنطق الأصلي الخاص بـ Change Order (محفوظ كما هو)
    if (showChangeOrderInAllTasks(user, task)) return true;

    // 2) المهندسون السينيور
    if (user.role === 'SENIOR_ENG') return true;

    // 3) المدراء (الإدارة العليا + مديرو التصميم + مديرو الإشراف + PM)
    const managerRoles = ['GM', 'AGM', 'DESIGN_MGR', 'SUP_MGR', 'PM'];
    if (managerRoles.includes(user.role)) return true;

    return false;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 flex items-center">
            <ListTodo className="mr-2 text-primary" size={28} />
            All Tasks
          </h1>
          <p className="text-sm text-gray-500">
            {canManage ? 'Manage and monitor all tasks across projects' : 'View all tasks'}
          </p>
          {/* ✅ NEW: توضيح القيد لمستخدمي الإشراف */}
          {isSupervisionOnlyViewer && (
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              <HardHat size={12} /> Supervision projects only (Supervision + Shared)
            </p>
          )}
        </div>
        <div className="flex items-center space-x-3">
          <div className="bg-gray-100 px-4 py-2 rounded-lg">
            <span className="text-sm text-gray-600">Total: </span>
            <span className="font-bold text-gray-800">{pagination.count}</span>
          </div>
          {canManage && (
            <Link 
              to="/tasks/create"
              className="bg-primary text-white px-4 py-2 rounded-lg bg-blue-800 flex items-center"
            >
              <Plus size={18} className="mr-1" /> Create Task
            </Link>
          )}
        </div>
      </div>

      {/* Search & Filters Toggle */}
      <div className="bg-white p-4 rounded-lg shadow-sm">
        <div className="flex items-center space-x-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 text-gray-600" size={18} />
            <input
              type="text"
              placeholder="Search by task title, project name, or engineer..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-900 bg-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`px-4 py-2 rounded-lg border flex items-center ${
              showFilters ? 'bg-primary text-white border-primary' : 'border-gray-300 text-gray-700'
            }`}
          >
            <Filter size={18} className="mr-2" /> Filters
          </button>
        </div>

        {/* Advanced Filters */}
        {showFilters && (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-4 mt-4 pt-4 border-t">
            <div>
              <label className="block text-xs font-semibold text-gray-800 mb-1">Status</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">All Statuses</option>
                <option value="UNCHARTED">Uncharted</option>
                <option value="UNDER_STUDY">Under Study</option>
                <option value="COMMENT">Comment</option>
                <option value="ON_GOING">On Going</option>
                <option value="COMPLETED">Completed</option>
                <option value="APPROVED">Approved</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-800 mb-1">Priority</label>
              <select
                value={filters.priority}
                onChange={(e) => handleFilterChange('priority', e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-800 mb-1">Stage</label>
              <select
                value={filters.stage}
                onChange={(e) => handleFilterChange('stage', e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">All Stages</option>
                <option value="CONCEPT">Concept</option>
                <option value="DC1">DC1</option>
                <option value="DC2">DC2</option>
                <option value="TENDER">Tender</option>
                {/* ✅ NEW: مرحلة IFC */}
                <option value="IFC">IFC </option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-800 mb-1">On Hold</label>
              <select
                value={filters.is_on_hold}
                onChange={(e) => handleFilterChange('is_on_hold', e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">All</option>
                <option value="true">On Hold Only</option>
                <option value="false">Active Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-800 mb-1">Department</label>
              <select
                value={filters.department}
                onChange={(e) => handleFilterChange('department', e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2 text-sm font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              >
                <option value="">All Departments</option>
                <option value="MECH">Mechanical</option>
                <option value="ELEC">Electrical</option>
                <option value="STRUCT">Structural</option>
                <option value="ARCH">Architectural</option>
                {/* ✅ NEW: 3 departments جديدة */}
                <option value="SUSTAIN">Sustainability</option>
                <option value="MGMNT">Management</option>
                <option value="PLANNING">Planning / Cost Estimate</option>
              </select>
            </div>
            <div className="md:col-span-2 flex items-end">
              <button
                onClick={() => {
                  setFilters({
                    search: '',
                    project: '',
                    assigned_to: '',
                    status: '',
                    priority: '',
                    stage: '',
                    is_on_hold: '',
                    department: '',
                  });
                  setCurrentPage(1);
                }}
                className="w-full px-4 py-2 border border-red-300 text-red-600 rounded-lg bg-red-50 text-sm hover:bg-red-100 transition"
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tasks Table */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Loader className="animate-spin text-primary" size={32} />
        </div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-lg shadow-sm">
          <ListTodo className="mx-auto text-gray-300 mb-3" size={48} />
          <p className="text-gray-500">No tasks found matching your filters.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-gray-600 uppercase text-xs">
                <tr>
                  <th className="p-4">Task</th>
                  <th className="p-4">Discipline</th>  
                  <th className="p-4">Project</th>
                  <th className="p-4">Assigned To</th>
                  <th className="p-4">Stage</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Priority</th>
                  <th className="p-4">Progress</th>
                  <th className="p-4">Start Date</th>
                  <th className="p-4">End Date</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tasks.map(task => {
                  const overdue = isOverdue(task.end_date) && 
                    task.status !== 'COMPLETED' && 
                    task.status !== 'APPROVED';
                    
                  return (
                    <tr 
                      key={task.id} 
                      className={`bg-gray-50 transition ${task.is_on_hold ? 'bg-red-50' : ''}`}
                    >
                      <td className="p-4">
                        <div className="flex items-center space-x-3">
                          {task.is_on_hold && (
                            <PauseCircle size={16} className="text-red-500 flex-shrink-0" />
                          )}
                          <div>
                            <Link 
                              to={`/tasks/${task.id}`}
                              className="font-semibold text-gray-800 text-primary hover:underline"
                            >
                              {task.title || task.discipline_name}
                            </Link>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Created: {new Date(task.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-gray-100 text-gray-700 text-xs font-medium">
                          {task.discipline_name || '—'}
                        </span>
                      </td>
                      <td className="p-4">
                        <div>
                          <p className="font-medium text-gray-800">{task.project_name}</p>
                          <p className="text-xs text-gray-500 font-mono">{task.project_no}</p>
                        </div>
                      </td>
                      <td className="p-4">
                        {task.assigned_to_name ? (
                          <div className="flex items-center space-x-2">
                            <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center">
                              <User size={14} className="text-primary" />
                            </div>
                            <span className="text-sm text-gray-700">{task.assigned_to_name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="p-4">
                        <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-semibold">
                          {task.stage}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`inline-flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(task.status)}`}>
                            {getStatusIcon(task.status)}
                            <span>{task.status.replace('_', ' ')}</span>
                          </span>
                          {isUpdated(task) && (
                            <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ring-1 ring-blue-200">
                              Updated
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center space-x-1">
                          <Flag size={14} className={getPriorityColor(task.priority)} />
                          <span className={`text-xs font-semibold ${getPriorityColor(task.priority)}`}>
                            {task.priority}
                          </span>
                        </div>
                      </td>
                      
                      {/* ✅ تم تصحيح عمود الإنجاز وإزالة </> الزائدة */}
                      <td className="p-4">
                        <div className="flex items-center space-x-2">
                          <div className="w-16 bg-gray-200 rounded-full h-1.5">
                            <div 
                              className="bg-blue-600 h-1.5 rounded-full"
                              style={{ width: `${task.progress_percentage || 0}%` }}
                            ></div>
                          </div>
                          <span className="text-xs text-gray-600">{task.progress_percentage || 0}%</span>
                        </div>
                      </td>

                      {/* ✅ تم تصحيح عمود تاريخ البداية */}
                      <td className="p-4">
                        <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                          <Calendar size={12} className="text-sky-600 flex-shrink-0" />
                          <span className="text-gray-800 font-semibold">
                            {formatDate(task.start_date)}
                          </span>
                        </div>
                      </td>

                      {/* ✅ تم تصحيح عمود تاريخ النهاية وعرض حالة التأخير */}
                      <td className="p-4">
                        <div className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                          <Calendar size={12} className={overdue ? "text-red-600 flex-shrink-0" : "text-sky-600 flex-shrink-0"} />
                          <span className={overdue ? "text-red-700 font-bold" : "text-gray-800 font-semibold"}>
                            {formatDate(task.end_date)}
                          </span>
                          {overdue && (
                            <span className="bg-red-100 text-red-800 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wide ring-1 ring-red-200">
                              Late
                            </span>
                          )}
                        </div>
                      </td>

                      {/* ✅ تم تصحيح عمود الإجراءات وإضافة فتحة <td> الناقصة */}
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <Link 
                            to={`/tasks/${task.id}`}
                            className="text-primary text-blue-800 text-xs font-semibold hover:underline whitespace-nowrap"
                          >
                            View Details →
                          </Link>
                          {canEditTaskInList(task) && (  
                            <Link 
                              to={`/tasks/${task.id}/edit`}
                              className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded-md text-xs font-bold transition shadow-sm"
                            >
                              <GitBranch size={12} />
                              Update
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination.count > 20 && (
            <div className="px-4 py-3 border-t bg-gray-50 flex items-center justify-between">
              <p className="text-sm text-gray-600">
                Showing {((currentPage - 1) * 20) + 1} to {Math.min(currentPage * 20, pagination.count)} of {pagination.count} tasks
              </p>
              <div className="flex space-x-2">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={!pagination.previous}
                  className="px-3 py-1.5 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 transition shadow-sm"
                >
                  ← Previous
                </button>
                <button
                  onClick={() => setCurrentPage(prev => prev + 1)}
                  disabled={!pagination.next}
                  className="px-3 py-1.5 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 transition shadow-sm"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AllTasks;
