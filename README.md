# 🛡️ FaceShield — AI 얼굴 자동 모자이크 웹스튜디오

> **라이브 데모 (GitHub Pages)**: https://ko9ma7.github.io/ai-face-mosaic/  
> **제작**: KO9MA LAB ([네이버 블로그](https://blog.naver.com/ko9ma7))

사진을 외부 서버로 단 1바이트도 올리지 않고, 내 브라우저 안에서 **Google MediaPipe BlazeFace (WASM/WebGL)** 온디바이스 AI가 사람 얼굴을 자동 인식해 모자이크·감성 블러·이모지 스티커로 가려주는 정적 웹서비스입니다.

## 주요 기능
- **100% 브라우저 로컬 처리 (서버 전송 0 bytes)**: 아이 사진·여행 사진·직장 사진도 외부 유출 걱정 없이 안전하게 처리
- **3가지 가림 스타일**: 픽셀 모자이크 · 감성 가우시안 블러 · 이모지 스티커(😎🐱🐻🌸⭐🙈🐶🥑)
- **개별 얼굴 클릭 ON/OFF**: 단체 사진에서 내 얼굴만 클릭해 모자이크 해제, 행인만 자동 가림
- **수동 영역 추가 모드**: 차량 번호판·택배 송장·뒷모습도 마우스 드래그로 추가 가림
- **원본 해상도 무손실 저장**: PNG/JPG 원클릭 저장 (워터마크 0%, EXIF 위치정보 자동 제거)
- **여러 장 일괄 처리 & 1초 샘플 체험** 지원

## 사용 기술
- `@mediapipe/tasks-vision` (`FaceDetector` + `blaze_face_short_range.tflite`)
- WebAssembly (WASM) / WebGL On-Device Inference
- HTML5 Canvas 2D Offscreen Rendering
- Vanilla HTML / CSS / ES Modules (빌드 도구 없이 GitHub Pages 즉시 배포)

## 1분 만에 내 깃허브 페이지로 포크해 쓰기
1. 우측 상단 **Fork** 버튼 클릭
2. 내 저장소의 `Settings → Pages → Branch: main / (root)` 선택 후 저장
3. 약 1분 뒤 `https://<내아이디>.github.io/ai-face-mosaic/` 주소로 바로 실행!

## License
MIT License
