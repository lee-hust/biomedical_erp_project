import React from 'react';
import { ComingSoon } from '../components/ui/ComingSoon';

export const BanDoPage: React.FC = () => (
  <ComingSoon
    title="Bản đồ 2D bệnh viện"
    subtitle="Sơ đồ phân bố thiết bị theo khoa phòng"
    icon="fa-map-location-dot"
    note="Module Bản đồ 2D cần thư viện SVG interactive. Sẽ được port sau khi hoàn thành các module CRUD chính."
  />
);
