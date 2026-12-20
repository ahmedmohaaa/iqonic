import { useState, useEffect } from 'react';
import { getDashboardData } from '../api/services/dashboard';
import { getGlobalFilterProjects } from '../api/services/projects';
import { useAuth } from '../context/AuthContext';
import { Folder, CheckCircle, Clock, AlertTriangle } from 'lucide-react';

const Dashboard = () => {
  const { user, isAccountant } = useAuth();
  const [data, setData] = useState(null);

  // ═══════════════════════════════════════════════════════════
  //  ✅ NEW: عدّاد مشاريع الإشراف فقط لجانب الإشراف
  //     زبادي (ahmed.zabady) + SUP_MGR + PM
  //     نفس قاعدة getUserScope المستخدمة في External Logs
  //     باقي المستخدمين: الرقم الأصلي من الباك-إند كما هو
  // ═══════════════════════════════════════════════════════════
  const isSupervisionSide =
    user?.username === 'ahmed.zabady' ||
    user?.role === 'SUP_MGR' ||
    user?.role === 'PM';

  const [supCount, setSupCount] = useState(null);
  const [sharedCount, setSharedCount] = useState(null);
  const [supLoading, setSupLoading] = useState(false);

  useEffect(() => {
    getDashboardData().then(res => setData(res.data));
  }, []);

  // ✅ NEW: جلب العدّادين بدقة (SUPERVISION فقط + المشتركة كتوضيح)
  useEffect(() => {
    if (!isSupervisionSide) {
      setSupCount(null);
      setSharedCount(null);
      return;
    }

    let cancelled = false;
    setSupLoading(true);

    (async () => {
      try {
        const [supRes, sharedRes] = await Promise.all([
          getGlobalFilterProjects({ scope: 'SUPERVISION', is_active: 'true', page_size: 1 }),
          getGlobalFilterProjects({ scope: 'BOTH', is_active: 'true', page_size: 1 }),
        ]);
        if (cancelled) return;
        const readCount = (res) => {
          const d = res?.data;
          if (typeof d?.count === 'number') return d.count;
          if (Array.isArray(d)) return d.length;
          if (Array.isArray(d?.results)) return d.results.length;
          return 0;
        };
        setSupCount(readCount(supRes));
        setSharedCount(readCount(sharedRes));
      } catch {
        if (!cancelled) {
          setSupCount(null);
          setSharedCount(null);
        }
      } finally {
        if (!cancelled) setSupLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [isSupervisionSide, user?.username]);

  if (!data) return <div>Loading Dashboard...</div>;

  // ✅ NEW: قيمة الكارت + سطر التوضيح (مع بديل آمن عند فشل الجلب)
  const activeProjectsValue =
    isSupervisionSide && supCount !== null
      ? supCount
      : data.metrics.active_projects;

  const activeProjectsCaption =
    isSupervisionSide
      ? (supCount === null
          ? 'Supervision scope'
          : `Supervision scope${sharedCount ? ` · +${sharedCount} shared` : ''}`)
      : null;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">{data.welcome_message}</h1>
      
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        {/* ✅ بيعد حسب القسم: تصميم للمصمم، إشراف للمشرف، والكل للمدراء */}
        {/* ✅ UPDATED: لجانب الإشراف يُعرض عدد مشاريع SUPERVISION فقط */}
        <MetricCard
          icon={Folder}
          title="Active Projects"
          value={activeProjectsValue}
          color="blue"
          caption={activeProjectsCaption}
          loading={isSupervisionSide && supLoading && supCount === null}
        />
        {/* ✅ بدل Completed → Approved */}
        <MetricCard icon={CheckCircle} title="My Approved Tasks" value={data.metrics.my_approved_tasks} color="green" />
        {/* ✅ كل المهام ما عدا المعتمدة */}
        <MetricCard icon={Clock} title="Pending Tasks" value={data.metrics.my_pending_tasks} color="yellow" />
        <MetricCard icon={AlertTriangle} title="Unread Notifications" value={data.metrics.unread_notifications} color="red" />
      </div>
    </div>
  );
};

// خريطة كلاسات Tailwind لتفادي مشاكل الحذف الديناميكي
const colorStyles = {
  blue: {
    border: 'border-blue-500',
    bg: 'bg-blue-100',
    text: 'text-blue-600',
  },
  green: {
    border: 'border-green-500',
    bg: 'bg-green-100',
    text: 'text-green-600',
  },
  yellow: {
    border: 'border-yellow-500',
    bg: 'bg-yellow-100',
    text: 'text-yellow-600',
  },
  red: {
    border: 'border-red-500',
    bg: 'bg-red-100',
    text: 'text-red-600',
  },
};

const MetricCard = ({ icon: Icon, title, value, color, caption, loading }) => {
  const style = colorStyles[color] || colorStyles.blue;

  return (
    <div className={`bg-white p-6 rounded-lg shadow flex items-center space-x-4 border-l-4 ${style.border}`}>
      <div className={`p-3 ${style.bg} rounded-full`}>
        <Icon className={style.text} size={24} />
      </div>
      <div>
        <p className="text-sm text-gray-500">{title}</p>
        <p className={`text-2xl font-bold ${style.text}`}>{loading ? '…' : value}</p>
        {/* ✅ NEW: سطر توضيحي اختياري (يظهر فقط عند تمريره) */}
        {caption && (
          <p className="text-[11px] text-gray-400 font-medium mt-0.5">{caption}</p>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
