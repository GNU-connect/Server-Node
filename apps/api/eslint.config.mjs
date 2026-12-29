// @ts-check
import { createConfig } from '@connectgnu/config/eslint';

// api는 기존 규칙 수준(타입 정보를 쓰지 않는 recommended)을 유지한다.
export default createConfig({ tsconfigRootDir: import.meta.dirname, typeChecked: false });
