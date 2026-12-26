# 本地化维护

界面文案在 `UI/DemandBusLines.mjs` 的 `copy` 和 `statusCopy` 中。游戏选项由 `Localization/ModLocale*.cs` 注册。游戏提示及生成的线路名来自 `ModLocaleMessages.cs`，与各处 `Notify` 或命名调用中的英文模板对应。编辑英文模板时，应一起修改调用方和后端词典键。

[术语库](glossary.json)记录八种语言的术语、含义及原版游戏词条。以安装版本的 `Locale.cok` 为原版名称参考。公交站设施和一次停靠需要不同的术语。数据图表里的覆盖率、车辆载客率和乘车人次分别定义。现有存档名、玩家设置的名字、第三方资产名由原数据提供。

修改一条文案时，先读触发代码和所在界面，再编辑八种语言。保留动态变量、单位、触发条件、动作范围、恢复方式与不可逆后果。台湾繁体中文按当地用语编辑。巴西葡萄牙语的公交站设施用 *ponto de ônibus*，停靠用 *parada*。避免将术语表机械应用到整段文案。

## 本地检查

```powershell
node Tests/UI/check-localization.cjs
node Tests/UI/localization-regressions.cjs
& Tests/run.ps1 -UI
& Release/Prepare.ps1 -OutputDirectory C:/CS2-Builds/DemandBusLines-review
```

`Tests/run.ps1 -UI` 还使用 `playwright-core`、已安装的 Chromium 浏览器和现有测试环境。浏览器测试使用模拟的游戏绑定，不加载或修改真实存档。另在 Gameface 内审核真实字体、缩放和原生选项界面。

`check-localization.cjs --catalog-json` 导出实际项目正在使用的文案、键及源码位置。可把该命令的输出导入审校表。翻译数组的语言顺序为简体、繁体、英语、德语、俄语、韩语、日语、巴西葡萄牙语。新增语言时须同时核对前端语言映射、后端消息顺序、游戏选项注册及测试用的原生语言代码。

`semantic-regressions.json` 保存经独立复核的典型错译及修订后的准确文案。检查器会验证这些文案，负向测试会回灌原有错译以确认拦截。修改其中的文案须再次核实实际代码语义；这些定点回归不代表其他任何文案已获语义认证。

## 高风险文案

[风险专项记录](risk-review.json)列出检查对象、代码依据与八语文案指纹。修改排查范围内的条目后，先逐语核实行为。用 `node Tests/UI/check-localization.cjs --fingerprints` 获取候选值，只更新实际已审过的条目，并保留复核依据。再运行正式检查。直接改指纹不会证明语义正确。

[检查规则](policy.json)记录明确禁止的错译，以及可以和英语拼写相同的词和理由。加入例外前先看实际语境。不要给未翻译的文本添加例外来通过检查。

母语审读需按语言单独登记复核者、范围及待确认项。没完成母语复核或实际游戏内验证时，应分别标明。可用两种证据辅助复核，但自动测试通过并不替代母语审读。
