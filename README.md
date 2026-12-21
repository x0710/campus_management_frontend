# 基于 React + TypeScript + Vite 的大学业务管理系统前端

项目需配合[后端](https://github.com/x0710/CampusManager)使用

面向使用人员的操作说明请见：[校园管理平台使用手册](docs/使用手册.md)。

---

### 环境要求

请确保本地已安装以下工具：

- yarn 前端包管理工具
- Node.js（本项目的构建和测试已在 Node.js 26 验证）

---

### 启动方式

1. 启动后端项目

请参见[后端项目#启动方式](https://github.com/x0710/CampusManager)

2. 部署前端

```bash
# 1. 克隆远程仓库
git clone git@github.com:x0710/campus_management_frontend.git
cd campus-management-frontend

# 2. 安装依赖并运行前端开发服务
yarn install --frozen-lockfile
yarn run dev
```

验证和构建：

```bash
yarn test
yarn lint
yarn build
```

---

### 校园墙（HPW）

在仓库根目录执行 `yarn install`，然后运行 `yarn dev:hpw`，打开 `http://localhost:5173/campus/hpw/`。端口被占用时以终端输出为准。

校园墙与党建、校园平台共用 React、TypeScript 和根目录的 Vite 配置。入口在 `src/main.hpw.tsx`，页面、组件、接口和状态分别在 `src/{pages,components,api,store}/hpw/` 下，静态资源在 `public-hpw/`。校园墙使用 MobX 管理交互状态，独立保存登录会话，站点基路径为 `/campus/hpw/`。开发服务器将 `/campus/hpw/api` 转发到原校园墙后端 `https://192.168.132.178:1309/api`。需要切换后端时，在根目录的 `.env.hpw.local` 设置 `VITE_API_ORIGIN` 并重启。如果在页面设置中手动保存过接口地址，请先清空该值以恢复开发代理。

运行 `yarn build:hpw` 可进行类型检查并构建到 `dist/hpw/`。部署时将该目录挂载到 `/campus/hpw/`，并将 `/campus/hpw/api/` 反向代理到后端的 `/api/`。

### 党建与校园平台（React）

本仓库用**同一份代码**承载两个部署项目。两个项目的区别只在于「对外提供哪些门户」，
不需要也不要靠长期分支隔离。

| 项目 | 启动 / 构建 | 站点基路径 | 对外门户 |
| --- | --- | --- | --- |
| 党建 | `yarn dev:party` / `yarn build:party` | `/campus/party` | 党员端、支部端、党委学院端、党委学校端、管理端 |
| 校园平台 | `yarn dev:campus` / `yarn build:campus` | `/campus/school` | 学生端、教师端、资料端、领导端、管理端 |

`yarn dev` 或 `yarn run dev` 同时启动三个项目，按一次 `Ctrl+C` 可同时停止。
`yarn build` 构建三个项目，产物分别输出到 `dist/party/`、`dist/campus/` 和 `dist/hpw/`。
联合部署时，将门户页 `dist/index.html` 放在站点根目录，将三个项目分别挂载到 `/campus/party/`、`/campus/school/` 和 `/campus/hpw/`，各自使用自己的 index.html 作为页面回退。

门户清单只在一处维护：`src/projects/index.ts`。新增或调整门户请改那里，
不要再增加「停用门户」这类反向开关——不在项目清单里的门户，连路由都不会注册。

以后改动的归属判断：

| 改动性质 | 放哪里 |
| --- | --- |
| 某个门户的页面 / 功能 | `src/pages/<门户>/` |
| 两个项目都要的（组织、成员、审批、请求、i18n 引擎） | 现有 `src/api`、`src/composables`、`src/hooks`、`src/components`、`src/utils` |
| 只影响某个项目的门户组合 / 品牌 / 术语 | `src/projects/` |
| 新增一个学校或客户 | 在 `src/projects/` 增加一个项目定义 |

分支只用于功能开发（`main` + `feature/*`）。不要再为「项目」建长期分支：
项目是构建配置，不是代码分叉，长期双分支只会让合并冲突不断累积。

---

站点基础路径通过 `VITE_APP_BASE` 配置，默认 `/campus/party`；所属项目通过 `VITE_PROJECT` 配置。
复制 `.env.example` 为 `.env.local`：

```dotenv
VITE_PROJECT=party
VITE_APP_BASE=/campus/party
# 留空时 API 自动使用站点基础路径下的 /api，也可独立填写完整后端地址。
VITE_API_BASE=
```

Vite 的 `base` 与运行时的 `APP_BASE` 共用这项配置；页面路由、JS/CSS、公共图片、
登录跳转和 CAS 前端回调均从基础路径派生。修改后需重启开发服务，生产环境需重新构建。
管理端入口不继承项目前缀，固定为与项目基路径同级的 `/campus/admin`：
党建构建 `/campus/party` 与校园构建 `/campus/school` 都对外提供该地址，
管理端页面代码共用，颜色与品牌随进入时所在项目的构建/部署切换。
开发服务器会自动回退到同一份页面，生产环境需按下方 Nginx 配置回退到 `index.html`。
`API_BASE` 默认跟随站点基础路径，也可用 `VITE_API_BASE` 单独覆盖。
同源部署需配置 Nginx 静态文件映射与页面回退，跨域 API 需由后端允许前端来源的 CORS 请求。
本地 Vite 代理将配置的 API 路径转发到 `http://localhost:8000/api`。

默认部署地址（党建项目，基路径 `/campus/party`）：

| 入口 | 路径 |
| --- | --- |
| 站点与门户选择 | `/campus/party` |
| 登录 | `/campus/party/login` |
| 党员个人端 | `/campus/party/member` |
| 支部、学院、学校端 | `/campus/party/branch`、`/campus/party/academy`、`/campus/party/school` |
| 管理端 | `/campus/admin`（与站点基础路径同级，不带 party 前缀） |
| 静态资源 | `/campus/party/assets/...` |
| API | `/campus/party/api/...` |

校园平台（基路径 `/campus/school`）同样结构：

| 入口 | 路径 |
| --- | --- |
| 站点与门户选择 / 登录 | `/campus/school`、`/campus/school/login` |
| 学生端 | `/campus/school/student` |
| 教师端 | `/campus/school/teacher` |
| 资料端 | `/campus/school/archive` |
| 领导端 | `/campus/school/leader` |
| 管理端 | `/campus/admin`（两个项目共用同一路径与同一套管理端代码，样式随所在项目构建） |
| 静态资源 / API | `/campus/school/assets/...`、`/campus/school/api/...` |

旧 `/campus/login`、`/campus/student`、`/campus/teacher`、`/campus/leader`、`/campus/admin/...`、`/campus/party/admin/...`、`/portal/...` 等地址进入前端后会迁移并保留参数和锚点。
校园构建的静态资源在 `/campus/school/` 下，Nginx 还需把 `/campus/admin` 的页面请求回退到 `/campus/school/index.html`（与党建构建回退到 `/campus/party/index.html` 同理）。
两个项目分别部署在不同域名或端口时，各自访问 `/campus/admin` 即使用本项目构建的管理端样式；若要在同一域名同时挂两套构建，需要把 `/campus/admin` 指定给其中一套，或另行按来源做管理端主题切换。
多应用共用域名时，Nginx 是否继续把旧地址交给本应用需单独配置；新链接始终使用站点基础路径。
修改部署基础路径后，后端 `CAS_SERVICE_URL` 和 Nginx 映射也需同步调整。

手机端使用抽屉菜单，顶部操作自动换行，宽表格可在内容区横向滚动。

支持日期查询的列表提供「创建日期（UTC）」筛选，日期格式为 `YYYY-MM-DD`，
包含所选起止日，也可仅填写一端；修改或清空筛选会回到第一页。
创建日期与请假时间、违规发生时间、日历事件时间分开查询。
用户列表和组织成员列表的日期条件会随页面返回保留，并在切换账户时隔离。

登录页支持用户名密码和 CAS 统一身份认证。点击「统一身份认证登录」后，
浏览器先访问 `/campus/party/api/auth/cas/login`，由后端设置流程 Cookie、生成 `state` 并跳转学校认证中心。
认证成功后，学校须跳回前端页面 `/campus/party/auth/cas/callback?ticket=...&state=...`。
前端页面再携带 `ticket`、`state` 和浏览器 Cookie 请求后端 `/campus/party/api/auth/cas/callback`，
收到 `token`、`user`、`last_login_at` 后保存登录态并进入站点根路径。CAS 登录不触发本地首次改密。

后端环境变量必须配置为前端回调页的完整 HTTPS 地址（域名请替换为实际部署域名）：

```dotenv
CAS_SERVICE_URL=https://partymc.jgsu.edu.cn/campus/party/auth/cas/callback
```

修改后需重启后端并从登录入口重新发起认证；学校注册的 service 规则须允许此地址及后端追加的随机 `state`。
登录入口、前端回调页和后端验票接口须使用同一域名的 HTTPS，以携带后端设置的安全 Cookie。

Nginx 须把前端回调页交给静态站点，把 API 路径转发到后端。以下假定构建产物放在
`/var/www/html/campus/party/`，后端监听 `127.0.0.1:8000`；请按实际目录和端口调整：

```nginx
location /campus/party/api/ {
    proxy_pass http://127.0.0.1:8000/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# 管理端 URL 不带 party 前缀，但复用同一份前端构建产物
location /campus/admin {
    root /var/www/html;
    try_files /campus/party/index.html =404;
}

location = /campus/party/auth/cas/callback {
    root /var/www/html;
    try_files /campus/party/index.html =404;
    add_header Cache-Control "no-store" always;
    add_header Referrer-Policy "no-referrer" always;
}
```

如果浏览器认证后直接显示包含 token 的 JSON，说明学校仍回调到后端 API，或 Nginx 把前端回调地址代理到了后端。
此时前端页面没有运行，不能接收该 JSON；需要同时检查后端 `CAS_SERVICE_URL` 与上述 Nginx 路由。



---

### 服务端口说明

同时启动时，党建端默认使用 `5173`，校园端默认使用 `5174`，校园墙使用 `5175`。打开根地址即可选择系统。需要更换端口时可运行 `yarn dev --port 5200`，三个实例将使用 5200、5201 和 5202。

---

### 访问入口

| 功能 | 地址 |
| :--- | :--- |
| 校园服务门户 | `http://localhost:5173/` 或 `http://localhost:5173/campus/` |
| 党建端 | `http://localhost:5173/campus/party/` |
| 校园端 | `http://localhost:5174/campus/school/` |
| 校园墙 | `http://localhost:5175/campus/hpw/` |


---

