import { Navigate, Route, Routes } from 'react-router-dom'
import Background from './components/Background'
import BoardPage from './pages/BoardPage'
import ReportPage from './pages/ReportPage'

export default function App() {
  return (
    <>
      <Background />
      <Routes>
        <Route path="/" element={<BoardPage />} />
        <Route path="/report" element={<ReportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}
