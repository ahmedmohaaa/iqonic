import { User, ArrowRight, Calendar, FileText, Hash, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';

const STATUS_CONFIG = {
  PENDING:            { label: 'Pending',            className: 'bg-yellow-100 text-yellow-800' },
  ENGINEER_RESPONDED: { label: 'Engineer Responded', className: 'bg-blue-100 text-blue-800' },
  APPROVED:           { label: 'Approved',           className: 'bg-green-100 text-green-800' },
  REJECTED:           { label: 'Rejected',           className: 'bg-red-100 text-red-800' },
};

// ✅ NEW: اسم المهندس مع حماية من الحقول الفارغة
const fullName = (u) => {
  if (!u) return '—';
  const n = [u.first_name, u.last_name].filter(Boolean).join(' ').trim();
  return n || u.username || '—';
};

const ReplacementCard = ({ request, type, canRespond, onRespond }) => {
  const isTask = type === 'tasks';
  const currentEngineer = request.requested_by || request.engineer;
  const suggestedEngineer = request.suggested_engineer;

  // ✅ UPDATED: للإشراف نستخدم role_display (أوضح من الكود الخام)
  const title = isTask
    ? request.task?.title || request.task?.discipline_name
    : (request.assignment?.role_display || request.assignment?.role);

  // ═══════════════════════════════════════════════════════════
  //  ✅ FIX جذري: رقم المشروع كان لا يظهر في طلبات الإشراف
  //     السبب: assignment.project يُسلسَل كرقم (PK) لا كائن
  //     الحل: نقرأ project_no / project_name المصرّح بهما
  //           في SupervisionTeamAssignmentSerializer
  //     + نُبقي مسار Task كما هو (كائن كامل)
  // ═══════════════════════════════════════════════════════════
  const rawProject = isTask ? request.task?.project : request.assignment?.project;
  const projectInfo = {
    id: (rawProject && typeof rawProject === 'object')
      ? rawProject.id
      : (rawProject ?? null),
    no: isTask
      ? rawProject?.project_no
      : (request.assignment?.project_no ?? rawProject?.project_no),
    name: isTask
      ? rawProject?.name
      : (request.assignment?.project_name ?? rawProject?.name),
  };

  const status = STATUS_CONFIG[request.status] || STATUS_CONFIG.PENDING;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 shadow-md transition overflow-hidden">
      {/* Header */}
      <div className="bg-red-50 px-4 py-3 border-b border-red-100">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-red-800 text-sm">Replacement Request</h3>
          <span className={`px-2 py-1 ${status.className} text-xs rounded-full font-semibold`}>
            {status.label}
          </span>
        </div>
        <p className="text-xs text-red-600 mt-1">
          {isTask ? 'Task' : 'Supervision Assignment'}: {title}
        </p>
        {/* ✅ NEW: رقم المشروع ظاهر أيضاً في الرأس (لا يمكن تفويته) */}
        {projectInfo.no && (
          <p className="text-[11px] text-red-700 mt-1 flex items-center gap-1 font-semibold">
            <Hash size={11} />
            <span className="font-mono">{projectInfo.no}</span>
            {projectInfo.name && <span className="font-medium text-red-600 truncate">· {projectInfo.name}</span>}
          </p>
        )}
      </div>

      {/* Body */}
      <div className="p-4 space-y-4">
        {/* Project Info — ✅ UPDATED: مربع واضح برقم المشروع + اسمه + رابط */}
        <div className="flex items-start gap-2 text-xs bg-blue-50 border border-blue-200 p-2.5 rounded">
          <FileText size={14} className="text-blue-700 mt-0.5 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wide text-blue-600">
                Project
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-bold text-blue-900 bg-white border border-blue-200 rounded px-1.5 py-0.5">
                <Hash size={10} /> {projectInfo.no || '—'}
              </span>
            </div>
            <p className="text-gray-700 font-medium mt-1 truncate">
              {projectInfo.name || '—'}
            </p>
          </div>
          {projectInfo.id && (
            <Link
              to={`/projects/${projectInfo.id}`}
              className="text-blue-700 hover:text-blue-900 flex-shrink-0"
              title="Open project"
            >
              <ExternalLink size={14} />
            </Link>
          )}
        </div>

        {/* Engineers Flow */}
        <div className="flex items-center justify-between space-x-2">
          <div className="flex-1 text-center">
            <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-1">
              <User size={18} className="text-gray-600" />
            </div>
            <p className="text-xs font-semibold text-gray-800 truncate" title={fullName(currentEngineer)}>
              {fullName(currentEngineer)}
            </p>
            <p className="text-[10px] text-gray-500">Current</p>
            {/* ✅ NEW: رقم المشروع تحت اسم المهندس الحالي (كما طلبت) */}
            {projectInfo.no && (
              <p className="text-[10px] text-gray-400 font-mono mt-0.5">#{projectInfo.no}</p>
            )}
          </div>
          <ArrowRight className="text-gray-400" size={20} />
          <div className="flex-1 text-center">
            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-1">
              <User size={18} className="text-blue-600" />
            </div>
            <p className="text-xs font-semibold text-blue-800 truncate" title={fullName(suggestedEngineer)}>
              {fullName(suggestedEngineer)}
            </p>
            <p className="text-[10px] text-blue-500">Suggested</p>
            {/* ✅ NEW: نفس المشروع للتوضيح أن التبديل عليه */}
            {projectInfo.no && (
              <p className="text-[10px] text-blue-400 font-mono mt-0.5">#{projectInfo.no}</p>
            )}
          </div>
        </div>

        {/* Reason */}
        <div className="bg-gray-50 p-3 rounded border border-gray-100">
          <p className="text-xs font-semibold text-gray-700 mb-1">Reason for Replacement:</p>
          <p className="text-sm text-gray-600 italic">"{request.reason}"</p>
        </div>

        {/* Dates */}
        <div className="flex items-center text-xs text-gray-500">
          <Calendar size={12} className="mr-1" />
          Requested on: {new Date(request.created_at).toLocaleDateString()}
        </div>
      </div>

      {/* Footer — يظهر فقط لمن يقدر يرد */}
      {canRespond && request.status === 'PENDING' && (
        <div className="px-4 py-3 bg-gray-50 border-t flex space-x-2">
          <button
            onClick={onRespond}
            className="flex-1 bg-primary text-white py-2 rounded text-sm font-semibold bg-blue-800 transition"
          >
            Review & Respond
          </button>
        </div>
      )}
    </div>
  );
};

export default ReplacementCard;
