import "@/lib/gsap.js";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from '@/app/App.jsx'
import { registerWebMcpTools } from '@/services/webmcp.js'


import "@/assets/styles/globals.css";

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)

// Exposes the site's read-only tools to an agent in the browser (WebMCP), where supported.
registerWebMcpTools()
