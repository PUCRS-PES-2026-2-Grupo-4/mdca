import type { SVGProps } from 'react'

export function HardHatIcon({ className = '', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg 
      viewBox="0 0 120 100" 
      className={className} 
      xmlns="http://www.w3.org/2000/svg" 
      {...props}
    >
      {/* Cúpula do capacete */}
      <path 
        d="M 20 70 Q 20 20 60 20 Q 100 20 100 70 Z" 
        fill="#FDE047" 
        stroke="#CA8A04" 
        strokeWidth="4" 
        strokeLinejoin="round" 
      />
      
      {/* Detalhe superior (crista) */}
      <path 
        d="M 45 20 L 45 10 Q 60 5 75 10 L 75 20 Z" 
        fill="#FDE047" 
        stroke="#CA8A04" 
        strokeWidth="4" 
        strokeLinejoin="round" 
      />
      
      {/* Cobertura de preenchimento para unir a crista à cúpula */}
      <path 
        d="M 46 20 Q 60 15 74 20" 
        fill="none" 
        stroke="#FDE047" 
        strokeWidth="6" 
      />

      {/* Brilho subtil na cúpula */}
      <path 
        d="M 32 45 Q 38 28 55 25" 
        fill="none" 
        stroke="#FEF08A" 
        strokeWidth="4" 
        strokeLinecap="round" 
        opacity="0.8"
      />

      {/* Aba do capacete */}
      <rect 
        x="10" 
        y="70" 
        width="100" 
        height="12" 
        rx="6" 
        fill="#FACC15" 
        stroke="#CA8A04" 
        strokeWidth="4" 
      />
      
      {/* Linha de brilho na aba */}
      <rect 
        x="16" 
        y="72" 
        width="88" 
        height="3" 
        rx="1.5" 
        fill="#FEF08A" 
        opacity="0.8" 
      />
    </svg>
  )
}