# Mewtools 编码规范

## 架构原则
- 高内聚低耦合：每个模块只负责一个领域，模块间通过明确接口通信。
- 单文件 ≤ 1000 行：超出时按职责拆分为多个文件。
- 关注点分离：UI 渲染、业务逻辑、系统能力、数据持久化分层。

## 目录结构
```
src/          # TSX 前端
  ui/         # 组件
  core/       # 状态机、搜索索引、插件加载
  types/      # 类型定义
ext/          # Rust 原生模块（nshm）
plugins/      # 示例插件
runtime/      # Sidecar JS 运行时
```

## TypeScript / TSX
- signal/effect 管理响应式状态。
- 组件按功能拆分，UI 不直接调 Rust，经 core 层。
- 类型完整，避免 any；公共类型放 src/types/。
- camelCase 变量/函数，PascalCase 组件/类型。

## Rust
- 每个 nshm 模块一个文件；职责单一。
- Result 传递错误，不 unwrap 生产路径。
- 平台相关用 cfg(target_os) 隔离。

## 通用
- 提交前 nsh check 通过。
- 注释解释「为什么」，不复述代码。
