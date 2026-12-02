import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import SetupOwnerPage from './features/auth/SetupOwnerPage'
import LoginPage from './features/auth/LoginPage'
import DashboardPlaceholder from './features/dashboard/DashboardPlaceholder'
import CreateEmployeePage from './features/users/CreateEmployeePage'
import StockInPage from './features/inventory/StockInPage'
import InventoryHistoryPage from './features/inventory/InventoryHistoryPage'

// Redirect to the dashboard after successful owner setup.
function SetupRoute() {
  const navigate = useNavigate()
  return <SetupOwnerPage onSuccess={() => navigate('/dashboard', { replace: true })} />
}

// Redirect to the dashboard after successful login.
function LoginRoute() {
  const navigate = useNavigate()
  return <LoginPage onSuccess={() => navigate('/dashboard', { replace: true })} />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/setup" element={<SetupRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/dashboard" element={<DashboardPlaceholder />} />
        <Route path="/employees/new" element={<CreateEmployeePage />} />
        <Route path="/inventory/stock-in" element={<StockInPage />} />
        <Route path="/inventory/movements" element={<InventoryHistoryPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
