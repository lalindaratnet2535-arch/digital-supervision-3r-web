import React from 'react'
import {createRoot} from 'react-dom/client'
import App from './App'
import './styles.css'
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)

if(import.meta.env.PROD && 'serviceWorker' in navigator){const register=()=>{void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js',{scope:import.meta.env.BASE_URL,updateViaCache:'none'}).then(reg=>{void reg.update().catch(()=>{})}).catch(()=>{/* online app still works */})};if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true})}
