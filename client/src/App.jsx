import { Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import MonitorDetail from './pages/MonitorDetail.jsx';
import NotFound from './pages/NotFound.jsx';
import Register from './pages/Register.jsx';

function ProtectedLayout({ children }) {
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        {children}
      </div>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/"
          element={(
            <ProtectedLayout>
              <Dashboard />
            </ProtectedLayout>
          )}
        />
        <Route
          path="/monitors/:id"
          element={(
            <ProtectedLayout>
              <MonitorDetail />
            </ProtectedLayout>
          )}
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AuthProvider>
  );
}
