import React from 'react'
import { createRoot } from 'react-dom/client'
import { JoinPage } from './pages/JoinPage'
import { PlayerPage } from './pages/PlayerPage'
import { HostPage } from './pages/HostPage'
import { ScreenPage } from './pages/ScreenPage'
import './styles.css'

const path = window.location.pathname
const Page = path === '/play' ? PlayerPage : path === '/host' ? HostPage : path === '/screen' ? ScreenPage : JoinPage
createRoot(document.getElementById('root')!).render(<React.StrictMode><Page/></React.StrictMode>)
