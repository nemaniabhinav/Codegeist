import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
export const metadata: Metadata = { title: 'ShipSignal | Release intelligence', description: 'Evidence-backed release risk intelligence for engineering teams.' }
export const viewport: Viewport = { themeColor: '#f5f7fb', colorScheme: 'light' }
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className="bg-background"><body className={`${inter.variable} font-sans antialiased`}>{children}</body></html>
}
