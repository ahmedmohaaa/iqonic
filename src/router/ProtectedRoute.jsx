import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ProtectedRoute = ({ children, allowedRoles, allowManagementSecretary, allowSecretaryDepartments, allowedUsernames }) => {
  const { user, loading } = useAuth();

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;

  // ✅ NEW: السماح بالـ username صراحةً (أقوى من الدور)
  if (allowedUsernames && allowedUsernames.includes(user.username)) {
    return children;
  }

  // ✅ السماح لسكرتيرة الإدارة (لندا) بالوصول إذا كان العنصر يدعمها
  if (allowManagementSecretary && user.role === 'SECRETARY' && user.department === 'Management') {
    return children;
  }

  // ✅ السماح لسكرتيرة قسم محدد (مثل سكرتيرة الإشراف)
  if (
    allowSecretaryDepartments &&
    user.role === 'SECRETARY' &&
    allowSecretaryDepartments.includes(user.department)
  ) {
    return children;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

export default ProtectedRoute;
