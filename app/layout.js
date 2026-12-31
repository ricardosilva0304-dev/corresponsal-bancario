import './globals.css';
import Shell from '../components/Shell';
export const metadata = { title: 'Corresponsal' };
export default function Layout({ children }) {
  return <html lang="es"><body><Shell>{children}</Shell></body></html>;
}
