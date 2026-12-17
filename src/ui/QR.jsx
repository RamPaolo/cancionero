/* Código QR (para que el grupo entre con la cámara del celular) */
import qrcode from 'qrcode-generator';
import { useMemo } from 'preact/hooks';
export function QR({ text, label }) {
  const svg = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(text); q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }, [text]);
  return <div class="qr" role="img" aria-label={label || 'Código QR'} dangerouslySetInnerHTML={{ __html: svg }} />;
}
