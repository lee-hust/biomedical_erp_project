import React from 'react';
import { ComingSoon } from '../components/ui/ComingSoon';

export const SinhMaPage: React.FC = () => (
  <ComingSoon
    title="Sinh mã thiết bị / vật tư"
    subtitle="Tạo QR / Barcode / mã RFID cho hàng nhập mới"
    icon="fa-qrcode"
    note="Module sinh mã hàng loạt sẽ được port sau khi hoàn thành CRUD thiết bị và vật tư đầy đủ."
  />
);
