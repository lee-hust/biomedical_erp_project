import React from 'react';
import { ComingSoon } from '../components/ui/ComingSoon';

export const QrCodePage: React.FC = () => (
  <ComingSoon
    title="QR / Barcode / RFID"
    subtitle="Quét mã và tra cứu nhanh thiết bị / vật tư"
    icon="fa-qrcode"
    note="Module quét mã cần tích hợp camera + thư viện quét (html5-qrcode). Sẽ port sau."
  />
);
