import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import SetupOwnerPage from './features/auth/SetupOwnerPage'
import DashboardPlaceholder from './features/dashboard/DashboardPlaceholder'
import CreateEmployeePage from './features/users/CreateEmployeePage'

// Connects the setup page to the router: after success, go to the Dashboard.
function SetupRoute() {
  const navigate = useNavigate()
  // "replace" removes /setup from the browser history,
  // so the Back button does not return to the setup form.
  return <SetupOwnerPage onSuccess={() => navigate('/dashboard', { replace: true })} />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/setup" element={<SetupRoute />} />
        <Route path="/dashboard" element={<DashboardPlaceholder />} />
        {/* Temporary: everything else goes to setup until SCRUM-15 adds Login. */}
        <Route path="*" element={<Navigate to="/setup" replace />} />
        {/* Add Employee page. Laravel decides who may create accounts (Owner only). */}
        <Route path="/employees/new" element={<CreateEmployeePage />} />
      </Routes>
    </BrowserRouter>
  )
}