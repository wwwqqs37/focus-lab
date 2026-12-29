# focus-lab

零依赖、纯本地运行的 **番茄钟 + 程序化白/粉红/布朗噪音混音台 + 10 周专注热力图**。

在线体验：**https://wwwqqs37.github.io/focus-lab/**

## 特性

- **实时程序化环境音合成**（无音频文件下载）：细雨滴答、深海浪潮、暖炉劈啪、粉红咖啡噪（Paul Kellet 三阶滤波器）、布朗深空噪（泄漏积分器），含 `图书馆深夜 / 雨夜自习 / 海边写码 / 一键静音` 预设。
- **番茄钟计时器**：`深度专注 25m / 短休 5m / 长休 15m`，SVG 呼吸圆环进度条。
- **本地专注统计热力图**：`localStorage` 持久化今日时长、连续打卡天数与 70 天热力格子。

## 验证与 CI

- `test/dsp.test.js`：`node --test` 校验频谱平滑度严格满足 `布朗 < 粉红 < 白噪音`、归一化无 NaN、时钟与打卡天数统计。
- `.github/workflows/ci.yml`：`ubuntu-latest` / `windows-latest` / `macos-15-intel` × Node 20/22。

## License

MIT
