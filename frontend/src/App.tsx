import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useOutletContext } from 'react-router-dom'
import SetupOwnerPage from './features/auth/SetupOwnerPage'
import LoginPage from './features/auth/LoginPage'
import DashboardPlaceholder from './features/dashboard/DashboardPlaceholder'
import CreateEmployeePage from './features/users/CreateEmployeePage'
import StockInPage from './features/inventory/StockInPage'
import StockOutPage from './features/inventory/StockOutPage'
import InventoryHistoryPage from './features/inventory/InventoryHistoryPage'
import AuthenticatedLayout from './components/layout/AuthenticatedLayout'
import CategoriesPage from './pages/CategoriesPage'
import CatalogPage from './pages/CatalogPage'
import PosPage from './features/pos/PosPage'
import SalesHistoryPage from './features/sales/SalesHistoryPage'
import SaleDetailsPage from './features/sales/SaleDetailsPage'
import type { AuthenticatedOutlet } from './components/layout/AuthenticatedLayout'

// Redirect to the dashboard after successful owner setup.
function SetupRoute() {
  const navigate = useNavigate()
  return <SetupOwnerPage onSuccess={() => navigate('/dashboard', { replace: true })} />
}

// Redirect to the dashboard after successful login.
function LoginRoute() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return <LoginPage
    sessionExpired={state?.sessionExpired === true}
    onSuccess={() => navigate('/dashboard', { replace: true })}
  />
}

function OwnerRoute() {
  const { user } = useOutletContext<AuthenticatedOutlet>()
  return user.is_owner ? <Outlet /> : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/setup" element={<SetupRoute />} />
        <Route path="/login" element={<LoginRoute />} />
        <Route element={<AuthenticatedLayout />}>
          <Route path="/dashboard" element={<DashboardPlaceholder />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/products" element={<CatalogPage />} />
          <Route path="/pos" element={<PosPage />} />
          <Route path="/sales/history" element={<SalesHistoryPage />} />
          <Route path="/sales/:id" element={<SaleDetailsPage />} />
          <Route element={<OwnerRoute />}>
            <Route path="/employees/new" element={<CreateEmployeePage />} />
          </Route>
          <Route path="/inventory/stock-in" element={<StockInPage />} />
          <Route path="/inventory/stock-out" element={<StockOutPage />} />
          <Route path="/inventory/movements" element={<InventoryHistoryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
