<template>
   <div class="app-container">
      <notify-landing-banner :project-code="pinnedProjectCode" @clear="clearNotifyPin" />
      <!-- 第一行：全局搜索 + 搜索/重置按钮 -->
      <div class="search-toolbar" v-show="showSearch">
         <el-input
            v-model="queryParams.keyword"
            placeholder="全局搜索 — 工程编号 / 项目名称 / 委托单位 / 项目类别 / 联系人"
            clearable
            size="default"
            class="global-search"
            @keyup.enter="handleQuery"
            @clear="handleQuery"
         >
            <template #prefix>
               <svg-icon icon-class="search" />
            </template>
         </el-input>
         <el-button type="primary" size="small" @click="handleQuery" style="flex-shrink:0;margin-left:8px">搜索</el-button>
         <el-button size="small" @click="resetQuery" style="flex-shrink:0;margin-left:4px">重置</el-button>
      </div>

      <!-- 第二行：状态胶囊导航 -->
      <div class="status-capsules" v-show="showSearch">
         <span class="status-label">状态：</span>
         <span
            v-for="item in statusCapsules"
            :key="item.value"
            :class="['status-capsule', { active: queryParams.status === item.value }]"
            @click="toggleStatus(item.value)"
         >
            {{ item.label }} {{ item.count > 0 ? item.count : '' }}
         </span>
         <span class="status-label" style="margin-left:12px">验线：</span>
         <span
            class="status-capsule"
            :class="{ active: queryParams.lineSetUnverified === 'true' }"
            title="项目类别为「管线定线」，且未被任何验线项目的「关联定线」引用"
            @click="toggleLineSetUnverified()"
         >已定未验</span>
         <span
            class="status-capsule"
            :class="{ active: queryParams.lineSetVerified === 'true' }"
            title="项目类别为「管线定线」，且已被其他项目的「关联定线」引用"
            @click="toggleLineSetVerified()"
         >已定已验</span>
      </div>

      <!-- 第三行：高级筛选折叠触发器 -->
      <div class="advanced-toggle" v-show="showSearch" @click="advancedVisible = !advancedVisible">
         <span class="toggle-arrow" :class="{ 'is-open': advancedVisible }">▼</span>
         <span class="toggle-label">高级筛选</span>
      </div>

      <!-- 第四行：高级筛选面板 -->
      <el-collapse-transition>
         <div v-show="advancedVisible" class="advanced-filter-panel">
            <div class="filter-grid">
               <div class="filter-item">
                  <div class="filter-item-label">负责人</div>
                  <el-select v-model="queryParams.leaderId" filterable clearable placeholder="全部负责人" style="width: 100%">
                     <el-option v-for="u in leaderOptions" :key="u.userId" :label="leaderLabel(u)" :value="u.userId">
                        <span :class="{ 'leader-dimissed': u.status === '1' }">{{ leaderLabel(u) }}</span>
                     </el-option>
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">合同</div>
                  <el-select
                     v-model="queryParams.contractId"
                     filterable remote reserve-keyword clearable
                     placeholder="输入合同编号/名称/委托单位搜索"
                     no-data-text="无匹配合同（可按编号 / 名称 / 委托单位 / 联系人搜索）"
                     :remote-method="searchContracts"
                     :loading="contractLoading"
                     style="width: 100%"
                     @visible-change="onContractVisibleChange"
                  >
                     <el-option v-for="c in contractOptions" :key="c.id" :label="fmtContractOption(c)" :value="c.id">
                        {{ fmtContractOption(c) }}<span v-if="c.clientUnit" class="contract-option-unit">｜{{ c.clientUnit }}</span>
                     </el-option>
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">工程编号</div>
                  <el-input v-model="queryParams.projectCode" placeholder="模糊搜索" clearable style="width: 100%" @keyup.enter="handleQuery" @clear="handleQuery" />
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">关联定线</div>
                  <el-input v-model="queryParams.relatedLineSetCode" placeholder="输入定线编号，查关联项目" clearable style="width: 100%" @keyup.enter="handleQuery" @clear="handleQuery" />
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">委托单位</div>
                  <el-select v-model="queryParams.clientUnit" filterable clearable placeholder="全部单位" style="width: 100%">
                     <el-option v-for="item in clientUnitOptions" :key="item" :label="item" :value="item" />
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">工程地点</div>
                  <el-input v-model="queryParams.projectLocation" placeholder="模糊搜索" clearable style="width: 100%" @keyup.enter="handleQuery" @clear="handleQuery" />
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">安排日期</div>
                  <el-date-picker
                     v-model="assignDateRange"
                     value-format="YYYY-MM-DD"
                     type="daterange"
                     range-separator="-"
                     start-placeholder="开始"
                     end-placeholder="结束"
                     style="width: 100%"
                     @change="onAssignDateChange"
                  />
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">办结日期</div>
                  <el-date-picker
                     v-model="closeDateRange"
                     value-format="YYYY-MM-DD"
                     type="daterange"
                     range-separator="-"
                     start-placeholder="开始"
                     end-placeholder="结束"
                     style="width: 100%"
                     @change="onCloseDateChange"
                  />
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">项目类别</div>
                  <el-select
                     v-model="queryParams.projectCategoryIds"
                     multiple
                     filterable
                     clearable
                     collapse-tags
                     collapse-tags-tooltip
                     :max-collapse-tags="2"
                     placeholder="全部类别（可多选）"
                     style="width: 100%"
                     @change="onCategoryFilterChange"
                  >
                     <el-option v-for="c in subCategoryOptions" :key="c.id" :label="c.label" :value="c.id" />
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">合同状态</div>
                  <el-select v-model="queryParams.contractStatus" clearable placeholder="全部" style="width: 100%" @change="handleQuery">
                     <el-option label="已关联合同" value="bound" />
                     <el-option label="未关联合同" value="unbound" />
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">工期超期</div>
                  <el-select v-model="queryParams.overdue" clearable placeholder="全部" style="width: 100%" @change="handleQuery">
                     <el-option label="仅看在办超期（手动录入）" value="true" />
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">项目性质</div>
                  <el-select v-model="queryParams.projectNature" clearable placeholder="全部" style="width: 100%" @change="handleQuery">
                     <el-option v-for="d in natureOptions" :key="d.value" :label="d.label" :value="d.value" />
                  </el-select>
               </div>
               <div class="filter-item">
                  <div class="filter-item-label">项目来源</div>
                  <el-select v-model="queryParams.dataSource" clearable placeholder="全部" style="width: 100%" @change="handleQuery">
                     <el-option v-for="d in sourceOptions" :key="d.value" :label="d.label" :value="d.value" />
                  </el-select>
               </div>
            </div>
            <!-- 快捷日期 -->
            <div class="quick-date-row">
               <span class="quick-date-label">快捷：</span>
               <el-button size="small" v-for="btn in quickDateBtns" :key="btn.label" @click="setQuickDate(btn.range)">{{ btn.label }}</el-button>
            </div>
            <!-- 分割线 -->
            <div class="filter-divider"></div>
            <!-- 筛选方案 -->
            <div class="scheme-row">
               <span class="scheme-label">筛选方案：</span>
               <span
                  v-for="s in savedSchemes"
                  :key="s.name"
                  :class="['scheme-tag', { active: currentSchemeName === s.name }]"
                  @click="loadSavedScheme(s.name)"
               >{{ s.name }}</span>
               <el-button link type="primary" size="small" @click="saveSchemeVisible = true">+ 保存当前</el-button>
               <span class="collapse-link" @click="advancedVisible = false">
                  收起 <span class="collapse-arrow">▲</span>
               </span>
            </div>
         </div>
      </el-collapse-transition>

      <!-- 第四行：操作按钮行（左：增删改，右：导出+列设置） -->
      <el-row :gutter="6" class="mb8 compact-ops" justify="space-between">
         <div style="display:flex;gap:6px;flex-wrap:wrap">
            <el-button type="primary" plain icon="Plus" size="small" @click="handleAdd" v-hasPermi="['project:project:add']">新增</el-button>
            <el-button type="info" plain icon="DocumentCopy" size="small" @click="handlePaste" v-hasPermi="['project:project:add']">粘贴</el-button>
            <el-button type="primary" plain icon="Download" size="small" @click="openOaSync" v-hasPermi="['project:project:oaSync']">OA同步</el-button>
            <el-button type="success" plain icon="Edit" size="small" :disabled="single" @click="handleUpdate" v-hasPermi="['project:project:edit']">修改</el-button>
            <el-button type="danger" plain icon="Delete" size="small" :disabled="multiple || deleteDisabledByClosed || selectAllMode" @click="handleDelete" v-hasPermi="['project:project:remove']">删除</el-button>
            <el-button type="warning" plain icon="Star" size="small" :disabled="multiple && !selectAllMode" @click="handleSetNature('mandate')" v-hasPermi="['project:project:edit']">设为指令性任务</el-button>
            <el-button plain icon="RefreshLeft" size="small" :disabled="multiple && !selectAllMode" @click="handleSetNature('normal')" v-hasPermi="['project:project:edit']">取消指令性任务</el-button>
            <el-button type="info" plain icon="Setting" size="small" @click="openMandateRule" v-hasPermi="['project:project:edit']">指令性规则</el-button>
         </div>
         <div style="display:flex;align-items:center;gap:6px;margin-top:5px">
            <el-button type="warning" plain icon="Download" size="small" @click="openExportDialog" v-hasPermi="['project:project:export']">导出</el-button>
            <right-toolbar size="small" v-model:showSearch="showSearch" :columns="columns" storage-key="project-list-columns" @queryTable="getList" />
         </div>
      </el-row>

      <!-- 跨页勾选提示条：普通跨页勾选 / 全选引导 / 全选模式（三者互斥） -->
      <div v-if="selectAllMode" class="cross-select-bar is-all">
         <span>已选择全部筛选结果 <b>{{ total || 0 }}</b> 条</span>
         <el-button link type="primary" size="small" @click="exitSelectAllMode">取消全选</el-button>
      </div>
      <div v-else-if="ids.length" class="cross-select-bar">
         <span>已选 <b>{{ ids.length }}</b> 条（跨页保留）</span>
         <el-button link type="primary" size="small" @click="clearCrossSelection">清空</el-button>
         <el-button v-if="showSelectAllHint" link type="primary" size="small" @click="enterSelectAllMode">选择全部 {{ total || 0 }} 条</el-button>
      </div>

      <el-table ref="tableRef" row-key="id" v-loading="loading" v-hover-h-scroll :data="projectList" stripe border :row-class-name="overdueRowClass">
         <el-table-column min-width="70" align="center" label="序号">
            <template #header>
               <el-checkbox :model-value="isAllChecked" :indeterminate="isIndeterminate" :disabled="selectAllMode" @change="handleCheckAll" /> 序号
            </template>
            <template #default="scope">
               <el-checkbox :model-value="!!checkedMap[scope.row.id]" style="margin-right:6px" :disabled="selectAllMode" @change="toggleRow(scope.row)" />
               <span>{{ (queryParams.pageNum - 1) * queryParams.pageSize + scope.$index + 1 }}</span>
            </template>
         </el-table-column>
         <el-table-column v-for="col in visibleColumns" :key="col.key" :label="col.label" align="center" :prop="col.prop" :show-overflow-tooltip="false" :min-width="colWidth(col)">
            <template #default="scope">
               <!-- 字典字段：按列 key 选择对应字典（status 之外还有 dataSource 等） -->
               <dict-tag v-if="col.type === 'dict'" :options="dictOptionsFor(col)" :value="col.key === 'dataSource' ? normalizeSourceValue(scope.row[col.prop]) : scope.row[col.prop]" />
               <!-- 日期字段：办结时间是 TIMESTAMP，这里按「办结日期」列只展示到日；
                    完整时分秒在「项目修改」弹窗的办结时间字段里查看与修改 -->
               <span v-else-if="col.type === 'date' && scope.row[col.prop]">{{ parseTime(scope.row[col.prop], '{y}-{m}-{d}') }}</span>
               <!-- 工期要求：X天 -->
               <span v-else-if="col.type === 'duration'"><span v-if="scope.row[col.prop] != null">{{ scope.row[col.prop] }}天</span></span>
               <!-- 总时长：办结/归档固定显示存储值，进行中实时计算 -->
               <span v-else-if="col.type === 'total'">
                  <span v-if="scope.row.status === 'closed' || scope.row.status === 'archived'">
                     <span v-if="scope.row.totalDuration != null">{{ scope.row.totalDuration }}天</span>
                     <span v-else>-</span>
                  </span>
                  <span v-else>
                     <span v-if="scope.row._duration != null">{{ scope.row._duration }}天</span>
                     <span v-else-if="scope.row.assignDate" class="duration-loading">计算中...</span>
                     <span v-else>-</span>
                  </span>
               </span>
               <!-- 动态字段：从 extra_data JSONB 取值 -->
               <span v-else-if="col.type === 'dynamic'"><span v-if="scope.row.extraData && scope.row.extraData[col.key] != null">{{ scope.row.extraData[col.key] }}</span></span>
               <!-- 项目类别：优先显示类别表规范名 categoryName，为空回退文本列 engineering_project
                    （文本列是「名称快照」，类别改名后不会自动变；规范名才是当前口径） -->
               <span v-else-if="col.prop === 'engineeringProject'">{{ scope.row.categoryName || scope.row.engineeringProject }}</span>
               <!-- 其他：直接显示 -->
               <span v-else>{{ scope.row[col.prop] }}</span>
            </template>
         </el-table-column>
         
         <el-table-column label="超期" align="center" min-width="96">
            <template #default="scope">
               <span v-if="scope.row.overdueDays > 0" class="overdue-badge">超期 {{ scope.row.overdueDays }} 天</span>
            </template>
         </el-table-column>

         <el-table-column label="操作" align="center" min-width="205" class-name="small-padding fixed-width" fixed="right">
            <template #default="scope">
               <el-button link type="primary" size="small" @click="handleView(scope.row)">详情</el-button>
               <!-- 已办结 / 已归档项目同样允许修改项目信息；办结时间在修改弹窗里改 -->
               <el-button link type="primary" size="small" @click="handleUpdate(scope.row)" v-hasPermi="['project:project:edit']">修改</el-button>
               <!-- 已办结/已归档不可再办结（此前只判 closed，归档项目还能点「办结」，一并修掉） -->
               <el-button link size="small" type="primary" v-if="scope.row.status !== 'closed' && scope.row.status !== 'archived'" v-hasPermi="['project:project:complete']" @click="handleComplete(scope.row)">办结</el-button>
            </template>
         </el-table-column>
      </el-table>

      <pagination v-show="total > 0" :total="total" v-model:page="queryParams.pageNum" v-model:limit="queryParams.pageSize" all-option @pagination="getList" />

      <!-- 添加或修改项目对话框 -->
      <el-dialog 
         :title="title" 
         :model-value="open" 
         @update:model-value="onFormDialogVisible" 
         width="80%" 
         append-to-body 
         :close-on-click-modal="false" 
         :close-on-press-escape="false"
      >
         <el-form ref="projectRef" v-loading="formLoading" :model="form" :rules="rules" label-width="100px">
            <el-row :gutter="20">
               <el-col :span="8">
                  <el-form-item label="工程编号" prop="projectCode">
                     <el-input v-model="form.projectCode" placeholder="请输入工程编号" maxlength="50" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="项目名称" prop="projectName">
                     <el-input v-model="form.projectName" placeholder="请输入项目名称" maxlength="200" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="项目类别" prop="engineeringProject">
                     <el-select v-model="form.engineeringProject" filterable clearable placeholder="请选择项目类别" style="width: 100%">
                        <el-option v-for="item in subCategoryOptions" :key="item.id" :label="item.label" :value="item.label" />
                     </el-select>
                  </el-form-item>
               </el-col>
            </el-row>
            <el-row :gutter="20">
               <el-col :span="8">
                  <el-form-item label="委托单位" prop="clientUnit">
                     <el-select v-model="form.clientUnit" filterable clearable allow-create placeholder="请选择或输入委托单位" style="width: 100%">
                        <el-option v-for="item in clientUnitOptions" :key="item" :label="item" :value="item" />
                     </el-select>
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="委托单位性质" prop="clientUnitNature">
                     <el-select v-model="form.clientUnitNature" clearable placeholder="请选择委托单位性质" style="width: 100%">
                        <el-option v-for="d in clientUnitNatureOptions" :key="d.value" :label="d.label" :value="d.value" />
                     </el-select>
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="工程地点" prop="projectLocation">
                     <el-input v-model="form.projectLocation" placeholder="请输入工程地点" maxlength="300" />
                  </el-form-item>
               </el-col>
            </el-row>
            <el-row :gutter="20">
               <el-col :span="8">
                  <el-form-item label="联系人" prop="contactName">
                     <el-input v-model="form.contactName" placeholder="请输入联系人" maxlength="50" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="联系电话" prop="contactPhone">
                     <el-input v-model="form.contactPhone" placeholder="请输入联系电话" maxlength="30" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="负责人" prop="leaderIds">
                     <el-select
                        v-model="form.leaderIds"
                        multiple filterable allow-create default-first-option
                        placeholder="选择或输入负责人姓名（不存在将自动建档）"
                        style="width: 100%"
                        @change="onLeaderChange"
                     >
                        <el-option v-for="user in leaderOptions" :key="user.userId" :label="leaderLabel(user)" :value="user.userId">
                           <span :class="{ 'leader-dimissed': user.status === '1' }">{{ leaderLabel(user) }}</span>
                        </el-option>
                     </el-select>
                  </el-form-item>
               </el-col>
               <el-col :span="8" v-if="relatedFieldVisible">
                  <el-form-item label="关联定线编号" label-width="110px" prop="relatedProjectId" :rules="relatedFieldRequired ? [{ validator: validateRelated, trigger: 'change' }] : []">
                     <el-autocomplete
                        v-model="relatedCodeInput"
                        :fetch-suggestions="fetchRelatedSuggestions"
                        clearable
                        placeholder="选择或直接输入编号（支持系统中不存在的编号）"
                        style="width: 100%"
                        @select="onRelatedSelect"
                        @blur="commitRelatedInput"
                        @clear="commitRelatedInput"
                     >
                        <template #default="{ item }">
                           <span>{{ item.value }}</span>
                           <span style="color: #909399; margin-left: 8px; font-size: 12px">{{ item.projectName }}</span>
                        </template>
                     </el-autocomplete>
                  </el-form-item>
               </el-col>
            </el-row>
            <el-row :gutter="20">
               <el-col :span="10">
                  <el-form-item label="合同" prop="contractId">
                     <el-select
                        v-model="form.contractId"
                        filterable
                        remote
                        reserve-keyword
                        placeholder="输入合同名称/编号/委托单位搜索"
                        no-data-text="无匹配合同（可按编号 / 名称 / 委托单位 / 联系人搜索）"
                        :remote-method="searchContracts"
                        :loading="contractLoading"
                        clearable
                        style="width: 100%"
                        @visible-change="onContractVisibleChange"
                     >
                        <el-option
                           v-for="item in contractOptions"
                           :key="item.id"
                           :label="fmtContractOption(item)"
                           :value="item.id"
                        >
                           {{ fmtContractOption(item) }}<span v-if="item.clientUnit" class="contract-option-unit">｜{{ item.clientUnit }}</span>
                        </el-option>
                     </el-select>
                  </el-form-item>
               </el-col>
               <el-col :span="4">
                  <el-form-item label="状态" v-if="form.id">
                     <dict-tag :options="proj_project_status" :value="form.status" />
                  </el-form-item>
               </el-col>
               <!-- 办结时间：仅已办结 / 已归档项目显示（未办结的项目不存在办结时间）；
                    带时分秒，保存时会重算该项目冻结的总时长快照 -->
               <el-col :span="10" v-if="formIsClosed">
                  <el-form-item label="办结时间" prop="closeTime">
                     <el-date-picker
                        v-model="form.closeTime"
                        type="datetime"
                        format="YYYY-MM-DD HH:mm:ss"
                        value-format="YYYY-MM-DD HH:mm:ss"
                        placeholder="请选择办结日期时间"
                        :clearable="false"
                        :disabled-date="disableFutureDate"
                        style="width: 100%" />
                     <div class="close-time-tip">
                        <span v-if="closeTimeBeforeAssign" class="close-time-warn">
                           ⚠ 办结时间早于安排日期：保存后安排日期将自动前移（总时长保持不变）
                        </span>
                        <span v-else-if="closeTimeDurationHint">保存后总时长将按此日期同步为 {{ closeTimeDurationHint }}</span>
                        <span v-else>办结时间可早于安排日期 / 创建时间，但不能晚于当前时间。跨月修改后已导出的月报数值将不再匹配。</span>
                     </div>
                  </el-form-item>
               </el-col>
            </el-row>
            <el-row :gutter="20">
               <el-col :span="8">
                  <el-form-item label="安排日期" prop="assignDate">
                     <el-date-picker v-model="form.assignDate" value-format="YYYY-MM-DD" type="date" placeholder="选择日期" clearable style="width: 100%" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="工期要求" prop="durationRequire">
                     <el-input-number v-model="form.durationRequire" :min="0" placeholder="天" controls-position="right" style="width: 100%" />
                  </el-form-item>
               </el-col>
               <el-col :span="8">
                  <el-form-item label="总时长" prop="totalDuration">
                     <el-input
                        :model-value="durationDisplay"
                        disabled
                        title="按工作日自动计算：安排日期 → 今天（含头含尾，自动排除周末/法定节假日）；项目办结后固定"
                     />
                  </el-form-item>
               </el-col>
            </el-row>
            <el-row :gutter="20">
               <el-col :span="24">
                  <el-form-item label="备注" prop="remark">
                     <el-input v-model="form.remark" type="textarea" placeholder="请输入备注" maxlength="500" :rows="2" />
                  </el-form-item>
               </el-col>
            </el-row>

            <!-- 首笔付款（可折叠） -->
            <el-divider />
            <div class="first-payment-header" @click="firstPaymentExpanded = !firstPaymentExpanded" style="cursor:pointer;display:flex;align-items:center;margin-bottom:12px;user-select:none">
               <el-icon :size="18" style="margin-right:8px;transition:transform .3s" :style="{ transform: firstPaymentExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }">
                  <ArrowRight />
               </el-icon>
               <span style="font-weight:600;font-size:14px">预付款</span>
               <el-tag v-if="firstPaymentAdvice" size="small" :type="firstPaymentAdvice.type" style="margin-left:12px">{{ firstPaymentAdvice.text }}</el-tag>
               <span v-if="selectedContractClientUnit" style="margin-left:auto;font-size:12px;color:#909399">💡 付款单位自动带入委托单位「{{ selectedContractClientUnit }}」</span>
            </div>
            <el-collapse-transition>
               <div v-show="firstPaymentExpanded" class="first-payment-panel">
                  <el-row :gutter="20">
                     <el-col :span="6">
                        <el-form-item label="付款金额" prop="firstPaymentAmount">
                           <el-input-number v-model="form.firstPaymentAmount" :min="0" :precision="2" placeholder="金额" controls-position="right" style="width: 100%" />
                        </el-form-item>
                     </el-col>
                     <el-col :span="6">
                        <el-form-item label="付款时间" prop="firstPaymentTime">
                           <el-date-picker v-model="form.firstPaymentTime" value-format="YYYY-MM-DD" type="date" placeholder="选择日期" clearable style="width: 100%" />
                        </el-form-item>
                     </el-col>
                     <el-col :span="6">
                     <el-form-item label="付款单位" prop="firstPaymentUnit">
                        <el-select v-model="form.firstPaymentUnit" filterable clearable allow-create placeholder="请选择或输入付款单位" style="width: 100%">
                           <el-option v-for="item in clientUnitOptions" :key="item" :label="item" :value="item" />
                        </el-select>
                     </el-form-item>
                     </el-col>
                     <el-col :span="6">
                        <el-form-item label="付款方式" prop="firstPaymentMethod">
                           <el-select v-model="form.firstPaymentMethod" clearable placeholder="请选择" style="width:100%">
                              <el-option label="银行转账" value="银行转账" />
                              <el-option label="现金" value="现金" />
                              <el-option label="支票" value="支票" />
                              <el-option label="电汇" value="电汇" />
                           </el-select>
                        </el-form-item>
                     </el-col>
                  </el-row>
               </div>
            </el-collapse-transition>
         </el-form>
         <template #footer>
            <div class="dialog-footer">
               <el-button type="primary" :disabled="formLoading || submitLoading" :loading="submitLoading" @click="submitForm">确 定</el-button>
               <el-button @click="cancel">取 消</el-button>
            </div>
         </template>
      </el-dialog>

      <!-- 办结时间已并入上面的「项目修改」弹窗，此处不再保留独立弹窗 -->

      <!-- 项目详情弹窗（承载 detail.vue 组件；:key 保证换项目时重新挂载取数） -->
      <el-dialog :model-value="detailDlgVisible" @update:model-value="detailDlgVisible = $event"
         width="92%" top="6vh" destroy-on-close append-to-body class="project-detail-dialog"
         :close-on-click-modal="false">
         <ProjectDetail
            v-if="detailDlgVisible"
            :key="detailDlgId"
            :project-id="detailDlgId"
            @close="detailDlgVisible = false"
            @saved="getList" />
      </el-dialog>

      <!-- 作业清单对话框 -->
      <el-dialog :title="'作业清单 — ' + currentProjectName" :model-value="taskListOpen" @update:model-value="taskListOpen = $event" width="900px" append-to-body>
         <el-table v-loading="taskLoading" :data="taskListData" stripe border max-height="500">
            <el-table-column label="任务名称" align="center" prop="taskName" :show-overflow-tooltip="false" min-width="160" />
            <el-table-column label="执行人" align="center" prop="userName" min-width="100" />
            <el-table-column label="安排日期" align="center" prop="assignDate" width="120">
               <template #default="scope">
                  <span>{{ parseTime(scope.row.assignDate, '{y}-{m}-{d}') }}</span>
               </template>
            </el-table-column>
            <el-table-column label="要求完成" align="center" prop="requiredFinishDate" width="120">
               <template #default="scope">
                  <span>{{ parseTime(scope.row.requiredFinishDate, '{y}-{m}-{d}') }}</span>
               </template>
            </el-table-column>
            <el-table-column label="实际完成" align="center" prop="actualFinishDate" width="120">
               <template #default="scope">
                  <span v-if="scope.row.actualFinishDate">{{ parseTime(scope.row.actualFinishDate, '{y}-{m}-{d}') }}</span>
                  <span v-else style="color: #c0c4cc">—</span>
               </template>
            </el-table-column>
            <el-table-column label="工期要求" align="center" prop="durationRequire" min-width="120" />
            <el-table-column label="总时长(天)" align="center" prop="totalDuration" width="100" />
            <el-table-column label="状态" align="center" prop="status" width="100">
               <template #default="scope">
                  <dict-tag :options="taskStatusTagOptions" :value="scope.row.status" />
               </template>
            </el-table-column>
            <el-table-column label="创建时间" align="center" prop="createTime" width="170">
               <template #default="scope">
                  <span>{{ parseTime(scope.row.createTime) }}</span>
               </template>
            </el-table-column>
         </el-table>
         <template #footer>
            <div class="dialog-footer">
               <el-button @click="taskListOpen = false">关 闭</el-button>
            </div>
         </template>
      </el-dialog>

      <!-- 状态变更对话框 -->
      <el-dialog title="变更项目状态" :model-value="statusOpen" @update:model-value="statusOpen = $event" width="420px" append-to-body>
         <el-form label-width="80px">
            <el-form-item label="项目名称">
               <span>{{ currentRow.projectName }}</span>
            </el-form-item>
            <el-form-item label="当前状态">
               <dict-tag :options="proj_project_status" :value="currentRow.status" />
            </el-form-item>
            <el-form-item label="变更为">
               <el-select v-model="targetStatus" placeholder="请选择目标状态" style="width: 100%">
                  <el-option v-for="s in allowedStatuses" :key="s.value" :label="s.label" :value="s.value" />
               </el-select>
            </el-form-item>
         </el-form>
         <template #footer>
            <div class="dialog-footer">
               <el-button type="primary" :loading="submitLoading" @click="submitStatusChange">确 定</el-button>
               <el-button @click="statusOpen = false">取 消</el-button>
            </div>
         </template>
      </el-dialog>

      <!-- 区域粘贴对话框 -->
      <el-dialog title="区域粘贴录入" :model-value="pasteOpen" @update:model-value="pasteOpen = $event" width="950px" append-to-body>
         <el-alert v-if="false" type="info" :closable="false" style="margin-bottom: 12px">
            <div>从 Excel 中选中一块区域（Ctrl+C），然后在此处粘贴（Ctrl+V），点击「解析数据」后可调整列映射。</div>
            <div>支持分隔符：Tab（Excel 直接复制）、连续空格、单个空格。</div>
            <div>默认列顺序：① 工程编号 ② 委托单位 ③ 联系人 ④ 联系电话 ⑤ 项目类别 ⑥ 工程地点 ⑦ 作业部门（自动跳过）⑧ 下达日期。</div>
            <div>列数不一致时按「尽量对齐」处理；工程编号为必填项，其余可留空。列映射可选择「不导入」来忽略某列。</div>
         </el-alert>
         <el-input
            v-model="pasteText"
            type="textarea"
            :rows="8"
            placeholder="工程编号(Tab)委托单位(Tab)联系人(Tab)联系电话(Tab)项目类别(Tab)工程地点(Tab)作业部门(Tab)下达日期&#10;例：XK2026001	某某公司	张三	13800138000	某安置房工程	某镇某村	测绘部	2026-09-10&#10;从 Excel 复制后粘贴到此处；也可用空格分隔，多个连续空格会自动视为一个分隔符..."
         />
         <div style="margin-top: 10px; text-align: right;">
            <el-button type="primary" @click="parsePasteData">解析数据</el-button>
            <el-button @click="pasteText = ''; pasteRows = []; pasteHeaders = []">清空</el-button>
         </div>
         <el-table v-if="pasteRows.length > 0" :data="pasteRows" border stripe max-height="300" style="margin-top: 12px">
            <el-table-column v-for="(header, index) in pasteHeaders" :key="index" :min-width="120" align="center">
               <template #header>
                  <el-select v-model="header.field" size="small" style="width: 130px" placeholder="选择字段" clearable>
                     <el-option label="不导入" value="" />
                     <el-option v-for="opt in fieldOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
                  </el-select>
               </template>
               <template #default="scope">
                  {{ scope.row[index] }}
               </template>
            </el-table-column>
         </el-table>
         <template #footer>
            <div class="dialog-footer">
               <span v-if="pasteRows.length > 0" style="float: left; color: #909399; line-height: 32px;">共解析到 {{ pasteRows.length }} 行数据</span>
               <el-button type="primary" :disabled="pasteRows.length === 0 || submitLoading" :loading="submitLoading" @click="submitPasteData">确认导入</el-button>
               <el-button @click="pasteOpen = false">取 消</el-button>
            </div>
         </template>
      </el-dialog>

      <!-- 保存筛选方案对话框 -->
      <el-dialog title="保存筛选方案" :model-value="saveSchemeVisible" @update:model-value="saveSchemeVisible = $event" width="400px" append-to-body>
         <el-form label-width="80px">
            <el-form-item label="方案名称">
               <el-input v-model="schemeName" placeholder="请输入方案名称" maxlength="30" @keyup.enter="saveScheme" />
            </el-form-item>
         </el-form>
         <template #footer>
            <el-button type="primary" @click="saveScheme">保 存</el-button>
            <el-button @click="saveSchemeVisible = false">取 消</el-button>
         </template>
      </el-dialog>

      <!-- OA 项目同步弹窗（视觉基线：Element Plus 默认蓝 + #f5f7fa / #ebeef5 浅灰面板、小尺寸控件） -->
      <el-dialog
         :model-value="oaSyncOpen"
         @update:model-value="oaSyncOpen = $event"
         title="OA 项目同步"
         append-to-body
         destroy-on-close
         :close-on-click-modal="false"
         class="oa-sync-dialog scrollbar"
         draggable
         width="1040px"
      >
         <!-- 状态与主动作 -->
         <div class="oa-sync-header">
            <div class="oa-sync-header-top">
               <div class="oa-sync-header-main">
                  <div class="oa-sync-header-title">
                     <el-tag size="small" :type="oaSyncStatus.enabled ? 'success' : 'info'" effect="light">
                        {{ oaSyncStatus.enabled ? '自动同步已启用' : '自动同步未启用' }}
                     </el-tag>
                     <span v-if="oaSyncStatus.running" class="oa-sync-running">同步进行中…</span>
                  </div>
                  <div
                     class="oa-sync-header-desc"
                     :title="oaSyncStatus.latest ? (oaSyncStatus.latest.message || oaBatchStatusText(oaSyncStatus.latest.status)) : ''"
                  >
                     <template v-if="oaSyncStatus.latest">
                        最近批次 #{{ oaSyncStatus.latest.id }} · {{ oaSyncStatus.latest.dateFrom }} ~ {{ oaSyncStatus.latest.dateTo }} ·
                        {{ oaSyncStatus.latest.message || oaBatchStatusText(oaSyncStatus.latest.status) }}
                     </template>
                     <template v-else>尚未执行同步，可先「测试连接」再「立即同步」。</template>
                  </div>
               </div>
               <div class="oa-sync-header-actions">
                  <el-button size="small" :loading="oaTestLoading" @click="handleTestOaConnection">测试连接</el-button>
                  <el-button size="small" type="primary" :loading="oaSyncLoading" @click="runOaSync()">立即同步</el-button>
                  <el-button size="small" :loading="oaStatusLoading" @click="loadOaSyncStatus">刷新</el-button>
               </div>
            </div>
            <div class="oa-sync-header-bottom">
               <span class="oa-sync-bar-label">补同步时间段</span>
               <el-date-picker
                  v-model="oaSyncRange"
                  class="oa-range-picker"
                  value-format="YYYY-MM-DD"
                  type="daterange"
                  range-separator="-"
                  start-placeholder="开始日期"
                  end-placeholder="结束日期"
               />
               <el-button
                  size="small"
                  type="warning"
                  plain
                  :loading="oaSyncLoading"
                  :disabled="!oaSyncRange || oaSyncRange.length !== 2"
                  @click="runOaSyncRange"
               >按时间段补同步</el-button>
               <span class="oa-sync-bar-spacer"></span>
               <span class="oa-sync-bar-hint">按工程编号判重，重复补同步不会重复入库</span>
            </div>
         </div>

         <!-- 最近批次概览 -->
         <div v-if="oaSyncStatus.latest" class="oa-sync-metrics">
            <div class="oa-metric">
               <span class="oa-metric-label">候选项目</span>
               <span class="oa-metric-value">{{ oaSyncStatus.latest.totalCandidates || 0 }}</span>
            </div>
            <div class="oa-metric">
               <span class="oa-metric-label">新增 / 待新增</span>
               <span class="oa-metric-value is-success">{{ oaSyncStatus.latest.insertedCount || 0 }}</span>
            </div>
            <div class="oa-metric">
               <span class="oa-metric-label">跳过</span>
               <span class="oa-metric-value">{{ oaSyncStatus.latest.skippedCount || 0 }}</span>
            </div>
            <div class="oa-metric">
               <span class="oa-metric-label">失败</span>
               <span class="oa-metric-value" :class="{ 'is-danger': (oaSyncStatus.latest.failedCount || 0) > 0 }">{{ oaSyncStatus.latest.failedCount || 0 }}</span>
            </div>
         </div>

         <!-- 未映射类别提醒 -->
         <div v-if="oaCategoryOverview.unmapped.length" class="oa-sync-warning">
            <div class="oa-sync-warning-main">
               <div class="oa-sync-warning-title">存在未配置映射的 OA 类别</div>
               <div class="oa-sync-warning-body">
                  {{ oaCategoryOverview.unmapped.map(x => x.oaCategoryName + '（' + x.projectCount + ' 条）').join('、') }}
                 已入库但项目类别为空，请配置映射后批量回填。
               </div>
            </div>
            <el-button link type="warning" size="small" @click="oaActiveTab = 'mappings'">去配置映射</el-button>
         </div>

         <el-tabs v-model="oaActiveTab" class="oa-sync-tabs" @tab-change="onOaTabChange">
            <el-tab-pane label="同步批次" name="batches">
               <div class="oa-sync-bar">
                  <span class="oa-sync-bar-label">批次查询</span>
                  <el-date-picker
                     v-model="oaBatchRange"
                     class="oa-range-picker"
                     value-format="YYYY-MM-DD"
                     type="daterange"
                     range-separator="-"
                     start-placeholder="开始日期"
                     end-placeholder="结束日期"
                  />
                  <el-button size="small" @click="loadOaSyncBatches">查询</el-button>
                  <span class="oa-sync-bar-spacer"></span>
                  <span class="oa-sync-bar-hint">点击批次行查看同步明细</span>
               </div>
               <el-table v-loading="oaBatchesLoading" class="oa-sync-table" :data="oaSyncBatches" border stripe size="small" max-height="340" highlight-current-row @row-click="onOaBatchRowClick">
                  <el-table-column label="批次" prop="id" width="80" align="center" />
                  <el-table-column label="触发" width="80" align="center">
                     <template #default="scope">{{ scope.row.triggerType === 'schedule' ? '定时' : '手动' }}</template>
                  </el-table-column>
                  <el-table-column label="状态" width="100" align="center">
                     <template #default="scope"><el-tag size="small" :type="oaBatchStatusType(scope.row.status)">{{ oaBatchStatusText(scope.row.status) }}</el-tag></template>
                  </el-table-column>
                  <el-table-column label="日期范围" min-width="180">
                     <template #default="scope">{{ scope.row.dateFrom }} ~ {{ scope.row.dateTo }}</template>
                  </el-table-column>
                  <el-table-column label="候选" prop="totalCandidates" width="65" align="center" />
                  <el-table-column label="新增" prop="insertedCount" width="65" align="center" />
                  <el-table-column label="跳过" prop="skippedCount" width="65" align="center" />
                  <el-table-column label="失败" prop="failedCount" width="65" align="center" />
                  <el-table-column label="开始时间" prop="startTime" min-width="160" />
                  <el-table-column label="说明" prop="message" min-width="220" show-overflow-tooltip />
               </el-table>
            </el-tab-pane>
            <el-tab-pane label="同步明细" name="items">
               <div class="oa-sync-bar">
                  <span class="oa-sync-bar-label">当前明细</span>
                  <span class="oa-sync-bar-strong">{{ oaSelectedBatchLabel }}</span>
                  <span class="oa-sync-bar-spacer"></span>
                  <span class="oa-sync-bar-hint">最多展示 500 条</span>
               </div>
               <el-table v-loading="oaItemsLoading" class="oa-sync-table" :data="oaSyncItems" border stripe size="small" max-height="380">
                  <el-table-column label="项目编号" prop="projectCode" min-width="150" show-overflow-tooltip />
                  <el-table-column label="项目名称" prop="projectName" min-width="240" show-overflow-tooltip />
                  <el-table-column label="状态" width="150" align="center">
                     <template #default="scope">
                        <el-tag size="small" :type="oaItemStatusType(scope.row.status, scope.row.message)">{{ oaItemStatusText(scope.row.status) }}</el-tag>
                     </template>
                  </el-table-column>
                  <el-table-column label="说明" prop="message" min-width="280" show-overflow-tooltip />
               </el-table>
            </el-tab-pane>
            <el-tab-pane name="mappings">
               <template #label>类别映射 <el-badge v-if="oaCategoryOverview.unmapped.length" :value="oaCategoryOverview.unmapped.length" class="oa-mapping-badge" /></template>
               <div class="oa-sync-bar">
                  <span class="oa-sync-bar-hint">为 OA 类别名指定系统项目类别；回填同步改写类别名称，修改映射后可重新回填。</span>
                  <span class="oa-sync-bar-spacer"></span>
                  <el-button
                     size="small"
                     type="warning"
                     plain
                     :loading="oaBackfillLoading"
                     :disabled="!oaCategoryOverview.pendingBackfillCount"
                     @click="handleBackfillOaCategories"
                  >按映射批量回填（{{ oaCategoryOverview.pendingBackfillCount || 0 }}）</el-button>
               </div>
               <div class="oa-mapping-form">
                  <el-form :inline="true" size="small">
                     <el-form-item label="OA 类别名">
                        <el-input v-model="oaMappingForm.oaCategoryName" placeholder="输入 OA 类别中文名" style="width: 200px" />
                     </el-form-item>
                     <el-form-item label="系统项目类别">
                        <el-select v-model="oaMappingForm.categoryId" filterable clearable placeholder="选择项目类别" style="width: 220px">
                           <el-option v-for="c in subCategoryOptions" :key="c.id" :label="c.label" :value="c.id" />
                        </el-select>
                     </el-form-item>
                     <el-form-item label="备注">
                        <el-input v-model="oaMappingForm.remark" placeholder="可选" style="width: 150px" />
                     </el-form-item>
                     <el-form-item>
                        <el-button size="small" type="primary" :loading="oaMappingSaving" @click="handleSaveOaMapping">保存映射</el-button>
                     </el-form-item>
                  </el-form>
               </div>
               <el-table v-loading="oaMappingLoading" class="oa-sync-table" :data="oaCategoryOverview.mappings" border stripe size="small" max-height="220">
                  <el-table-column label="OA 类别名" prop="oaCategoryName" min-width="200" show-overflow-tooltip />
                  <el-table-column label="系统项目类别" prop="categoryName" min-width="180" show-overflow-tooltip />
                  <el-table-column label="备注" prop="remark" min-width="160" show-overflow-tooltip />
                  <el-table-column label="操作" width="140" align="center">
                     <template #default="scope">
                        <el-button link type="primary" size="small" @click="fillOaMappingForm(scope.row)">编辑</el-button>
                        <el-button link type="danger" size="small" @click="handleDeleteOaMapping(scope.row)">删除</el-button>
                     </template>
                  </el-table-column>
               </el-table>
               <div v-if="oaCategoryOverview.unmapped.length" class="oa-unmapped-list">
                  <div class="oa-sync-bar-label">未映射的 OA 类别（点击标签快速填入）</div>
                  <div class="oa-unmapped-tags">
                     <el-tag
                        v-for="u in oaCategoryOverview.unmapped"
                        :key="u.oaCategoryName"
                        class="oa-unmapped-tag"
                        type="warning"
                        size="small"
                        effect="plain"
                        @click="oaMappingForm.oaCategoryName = u.oaCategoryName"
                     >{{ u.oaCategoryName }}（{{ u.projectCount }} 条）</el-tag>
                  </div>
               </div>
            </el-tab-pane>
         </el-tabs>
         <template #footer>
            <el-button size="small" @click="oaSyncOpen = false">关 闭</el-button>
         </template>
      </el-dialog>

      <!-- 指令性任务规则弹窗（按委托单位关键词自动判定 + 一键回填存量） -->
      <el-dialog
         :model-value="mandateRuleOpen"
         @update:model-value="mandateRuleOpen = $event"
         title="指令性任务规则"
         append-to-body
         destroy-on-close
         :close-on-click-modal="false"
         class="scrollbar"
         width="760px"
         draggable
      >
         <div class="mandate-tip">
            委托单位名称<b>包含</b>任一启用关键词的项目 → 判定为「指令性任务」：其外部产值<b>不计入</b>应收账款 / 全量外部产值，改道到「指令性任务」独立指标；<b>内部产值照常计算</b>。
         </div>
         <div class="mandate-switch-row">
            <span class="mandate-switch-label">新建 / 导入项目时自动打标</span>
            <el-switch v-model="mandateAutoMatch" :loading="mandateAutoLoading" @change="handleAutoMatchChange" />
            <span class="mandate-switch-hint">{{ mandateAutoMatch ? '开启：命中关键词的项目将自动标记' : '关闭：仅手动标记生效（规则仍用于一键回填 / 预览）' }}</span>
         </div>
         <div class="mandate-add-row">
            <el-input
               v-model="mandateNewKeyword"
               placeholder="委托单位关键词，例如：西安市勘察测绘院"
               clearable
               style="flex: 1"
               @keyup.enter="handleAddRule"
            />
            <el-button type="primary" size="small" :loading="mandateSubmitLoading" :disabled="!mandateNewKeyword" @click="handleAddRule">添加关键词</el-button>
         </div>
         <el-table v-loading="mandateRuleLoading" :data="mandateRules" stripe border size="small" max-height="250">
            <el-table-column label="关键词（包含匹配）" prop="keyword" min-width="200" show-overflow-tooltip />
            <el-table-column label="启用" width="80" align="center">
               <template #default="scope">
                  <el-switch :model-value="scope.row.enabled === '0'" @change="val => handleToggleRule(scope.row, val)" />
               </template>
            </el-table-column>
            <el-table-column label="备注" prop="remark" min-width="150" show-overflow-tooltip>
               <template #default="scope">{{ scope.row.remark || '—' }}</template>
            </el-table-column>
            <el-table-column label="操作" width="80" align="center">
               <template #default="scope">
                  <el-button link type="danger" size="small" @click="handleDeleteRule(scope.row)">删除</el-button>
               </template>
            </el-table-column>
         </el-table>
         <div class="mandate-preview-row">
            <span>当前启用关键词命中 <b class="mandate-num">{{ mandatePreviewData.matchedCount || 0 }}</b> 个项目，其中已标记为指令性任务 <b class="mandate-num">{{ mandatePreviewData.alreadyCount || 0 }}</b> 个</span>
            <el-button
               type="warning"
               plain
               size="small"
               :loading="mandateApplyLoading"
               :disabled="!mandatePreviewData.matchedCount"
               @click="handleApplyRule"
            >一键回填存量（设为指令性任务）</el-button>
         </div>
         <template #footer>
            <el-button @click="mandateRuleOpen = false">关 闭</el-button>
         </template>
      </el-dialog>

      <!-- 导出项目数据：可选范围（全部筛选结果 / 仅已勾选的行）+ 可选字段（拖拽排序） -->
      <el-dialog
         :model-value="exportOpen"
         @update:model-value="exportOpen = $event"
         title="导出项目数据"
         append-to-body
         :close-on-click-modal="false"
         class="scrollbar"
         width="760px"
      >
         <el-form label-width="76px" size="small">
            <el-form-item label="导出范围">
               <el-radio-group v-model="exportScope">
                  <el-radio value="filter">全部筛选结果（{{ total || 0 }} 条）</el-radio>
                  <el-radio value="selected" :disabled="!ids.length">仅已勾选的行（{{ ids.length }} 条）</el-radio>
               </el-radio-group>
            </el-form-item>
         </el-form>

         <div class="export-tip">
            左侧勾选要导出的字段，右侧可拖拽调整列顺序；单次最多导出 {{ EXPORT_MAX_ROWS }} 行，超出请先用筛选条件缩小范围。
         </div>

         <div class="export-panes">
            <!-- 左：可选字段 -->
            <div class="export-pane">
               <div class="export-pane-head">
                  <el-checkbox
                     :model-value="exportAllChecked"
                     :indeterminate="exportSomeChecked"
                     @change="toggleExportAll"
                  >全部字段（{{ exportColumnList.length }}）</el-checkbox>
               </div>
               <div class="export-pane-body" v-loading="exportFieldLoading" element-loading-text="字段加载中...">
                  <template v-for="g in exportFieldGroups" :key="g.group">
                     <div class="export-group-title">{{ g.label }}</div>
                     <div v-for="c in g.fields" :key="c.key" class="export-field" @click="toggleExportField(c)">
                        <el-checkbox :model-value="!!exportFieldSet[c.key]" @click.stop @change="toggleExportField(c)" />
                        <span class="export-field-label">{{ c.label }}</span>
                     </div>
                  </template>
               </div>
            </div>

            <!-- 右：已选字段（拖拽排序） -->
            <div class="export-pane">
               <div class="export-pane-head">
                  <span>已选字段（{{ exportFields.length }}）· 拖拽排序</span>
                  <el-button link type="primary" size="small" @click="resetExportFields">恢复默认</el-button>
               </div>
               <div class="export-pane-body">
                  <div
                     v-for="(key, idx) in exportFields"
                     :key="key"
                     :class="['export-sel', { 'is-dragging': exportDragIdx === idx, 'is-over': exportOverIdx === idx && exportDragIdx !== idx }]"
                     @dragover.prevent="exportOverIdx = idx"
                     @dragleave="exportOverIdx = -1"
                     @drop.prevent="exportDrop(idx)"
                     @dragend="exportDragIdx = -1; exportOverIdx = -1"
                  >
                     <span class="drag-handle" title="拖拽调整顺序" draggable="true" @dragstart="exportDragStart(idx)"></span>
                     <span class="export-sel-idx">{{ idx + 1 }}</span>
                     <span class="export-sel-label">{{ exportLabelOf(key) }}</span>
                     <span class="export-sel-ops">
                        <el-button link size="small" :disabled="idx === 0" @click="moveExportField(idx, -1)" title="上移">↑</el-button>
                        <el-button link size="small" :disabled="idx === exportFields.length - 1" @click="moveExportField(idx, 1)" title="下移">↓</el-button>
                        <el-button link type="danger" size="small" @click="removeExportField(key)" title="移除">✕</el-button>
                     </span>
                  </div>
                  <div v-if="!exportFields.length" class="export-empty">请至少选择一个字段</div>
               </div>
            </div>
         </div>

         <template #footer>
            <el-button size="small" @click="exportOpen = false">取 消</el-button>
            <el-button
               type="primary"
               size="small"
               :loading="exportLoading"
               :disabled="!exportFields.length"
               @click="submitExport"
            >确定导出</el-button>
         </template>
      </el-dialog>
   </div>
</template>

<script setup name="Project">
import { listProject, getProject, addProject, updateProject, delProject, completeProject, changeProjectStatus, batchAddProject, getProjectStatusCounts, getDistinctValues, getProjectColumns, getRelatedCandidates, getLeaderOptions, ensureLeader, exportProject, updateProjectCloseTime } from "@/api/project/project"
import { saveAs } from 'file-saver'
import { mandateRuleList, mandatePreview, addMandateRule, updateMandateRule, delMandateRule, applyMandateRule, setProjectNature, setMandateAutoMatch } from "@/api/project/mandate"
import { getOaSyncStatus, getOaSyncBatches, testOaConnection, triggerOaSync, getOaSyncItems, getOaCategoryMappings, saveOaCategoryMapping, deleteOaCategoryMapping, backfillOaCategories } from "@/api/project/oaSync"
import cache from '@/plugins/cache'
import { categoryTreeselectFull } from "@/api/project/category"
import { listTask } from "@/api/project/task"
import { listContract } from "@/api/project/contract"
import { ArrowRight } from '@element-plus/icons-vue'
import { checkRole } from "@/utils/permission"
import { countWorkdays, batchCountWorkdays } from "@/utils/workday"
import { withTaskStatusAliases } from "@/utils/projStatus"
import { nextTick, reactive, watch } from "vue"
import { useRoute } from "vue-router"
import ProjectDetail from "@/views/project/project/detail.vue"
import useSearchMemoryStore from "@/store/modules/searchMemory"
import { useNotifyLanding } from "@/utils/useNotifyLanding"
import NotifyLandingBanner from "@/components/NotifyLandingBanner"
import { getExportFields } from "@/api/project/exportFields"
import { fallbackExportFields, exportGroupLabel } from "@/utils/projectExportFields"
/** 格式化日期 YYYY-MM-DD */
function fmt(d) { return d.toISOString().slice(0, 10) }

const { proxy } = getCurrentInstance()
const { proj_project_status, proj_task_status, proj_project_source, proj_project_nature, proj_client_unit_nature } = useDict("proj_project_status", "proj_task_status", "proj_project_source", "proj_project_nature", "proj_client_unit_nature")
/**
 * 项目来源内置中文口径：即使数据库字典未部署、缺 oa 项，或字典标签本身是英文，
 * 也保证列表与高级筛选显示中文，而不是把 manual / import / oa 原样打印出来。
 * 字典中存在同值且为有效中文标签时，以字典标签与配色为准。
 */
const BUILTIN_SOURCE_OPTIONS = [
  { value: 'manual', label: '手动录入', elTagType: 'info' },
  { value: 'import', label: 'Excel 导入', elTagType: 'primary' },
  { value: 'oa', label: 'OA 同步', elTagType: 'success' }
]
function mergeSourceOptions(dict) {
  const list = Array.isArray(dict) ? dict : []
  const byValue = new Map()
  list.forEach(d => {
    if (d && d.value !== undefined && d.value !== null && String(d.value).trim() !== '') {
      byValue.set(String(d.value).trim().toLowerCase(), d)
    }
  })
  const merged = BUILTIN_SOURCE_OPTIONS.map(base => {
    const d = byValue.get(base.value)
    const label = d && d.label && String(d.label).trim() !== '' && String(d.label).trim() !== base.value
      ? String(d.label).trim()
      : base.label
    return {
      value: base.value,
      label,
      elTagType: (d && (d.elTagType || d.listClass)) || base.elTagType
    }
  })
  list.forEach(d => {
    const key = d && d.value !== undefined && d.value !== null ? String(d.value).trim().toLowerCase() : ''
    if (key && !BUILTIN_SOURCE_OPTIONS.some(b => b.value === key)) {
      merged.push({
        value: d.value,
        label: d.label || key,
        elTagType: d.elTagType || d.listClass || 'info'
      })
    }
  })
  return merged
}
const sourceOptions = computed(() => mergeSourceOptions(proj_project_source.value))
/** 列表单元格用同一口径，并兼容库中大写/带空格的来源值 */
function normalizeSourceValue(v) {
  if (v === null || v === undefined || v === '') return v
  return String(v).trim().toLowerCase()
}

/** 渲染用任务状态字典：补充导入旧码 finished，避免 <dict-tag> 原样打印英文（详见 utils/projStatus.js） */
const taskStatusTagOptions = computed(() => withTaskStatusAliases(proj_task_status.value))
const searchMemory = useSearchMemoryStore()

const projectList = ref([])
const open = ref(false)
/** 修改弹窗表单数据加载中（先开窗 + 遮罩，后台取数填充，避免点击后空白等待） */
const formLoading = ref(false)
/** 修改弹窗请求令牌：关闭/重开时自增，使在途请求失效，防止旧响应覆盖新表单 */
let formSeq = 0
/** 详情弹窗：detailDlgId 变化即重新挂载详情组件（配合 :key 使用） */
const detailDlgVisible = ref(false)
const detailDlgId = ref(null)
const loading = ref(true)
/** 表单/状态变更/批量粘贴提交中（防重复提交，绑定对应提交按钮 :loading） */
const submitLoading = ref(false)
const showSearch = ref(true)
/** 表格列显隐配置（后端接口动态加载；序号、操作列固定不参与） */
const columns = ref({})
/** 当前可见列（按接口返回顺序过滤） */
const visibleColumns = computed(() => Object.values(columns.value).filter(c => c.visible))
const COLUMNS_STORAGE_KEY = 'project-list-columns'
/** 上次见到的列 key 集合：用于识别「新上线的列」，新列按后端默认显隐，不继承本地旧偏好 */
const COLUMNS_KNOWN_KEY = 'project-list-columns-known'
/** 项目来源列首次上线强制显示标记：避免存量用户旧偏好把新列压在隐藏态，之后尊重手动显隐 */
const COLUMNS_DATASOURCE_SHOWN_KEY = 'project-list-columns-datasource-shown'
/** 兜底清单：后端接口不可用（如后端未重启）时使用，保证表格不退化 */
const FALLBACK_COLUMNS = [
  { key: 'projectCode', label: '工程编号', type: 'text', group: 'business', prop: 'projectCode', defaultVisible: true },
  { key: 'clientUnit', label: '委托单位', type: 'text', group: 'business', prop: 'clientUnit', defaultVisible: true },
  { key: 'clientUnitNature', label: '委托单位性质', type: 'dict', group: 'business', prop: 'clientUnitNature', defaultVisible: true },
  { key: 'engineeringProject', label: '项目类别', type: 'text', group: 'business', prop: 'engineeringProject', defaultVisible: true },
  { key: 'relatedProjectCode', label: '关联定线编号', type: 'text', group: 'business', prop: 'relatedProjectCode', defaultVisible: true },
  { key: 'projectLocation', label: '工程地点', type: 'text', group: 'business', prop: 'projectLocation', defaultVisible: true },
  { key: 'status', label: '状态', type: 'dict', group: 'business', prop: 'status', defaultVisible: true },
  { key: 'closeTime', label: '办结日期', type: 'date', group: 'business', prop: 'closeTime', defaultVisible: true },
  { key: 'projectNature', label: '项目性质', type: 'dict', group: 'business', prop: 'projectNature', defaultVisible: true },
  { key: 'dataSource', label: '项目来源', type: 'dict', group: 'business', prop: 'dataSource', defaultVisible: true },
  { key: 'projectName', label: '项目名称', type: 'text', group: 'business', prop: 'projectName', defaultVisible: false },
  { key: 'contractName', label: '合同', type: 'text', group: 'business', prop: 'contractName', defaultVisible: false },
  { key: 'contractNo', label: '合同编号', type: 'text', group: 'business', prop: 'contractNo', defaultVisible: false },
  { key: 'contractAmount', label: '合同金额', type: 'number', group: 'business', prop: 'contractAmount', defaultVisible: false },
  { key: 'internalOutput', label: '内部产值', type: 'number', group: 'business', prop: 'internalOutput', defaultVisible: false },
  { key: 'externalOutput', label: '外部产值', type: 'number', group: 'business', prop: 'externalOutput', defaultVisible: false },
  { key: 'leaderNames', label: '负责人', type: 'text', group: 'business', prop: 'leaderNames', defaultVisible: true },
  { key: 'assignDate', label: '安排日期', type: 'date', group: 'business', prop: 'assignDate', defaultVisible: true },
  { key: 'durationRequire', label: '工期要求', type: 'duration', group: 'business', prop: 'durationRequire', defaultVisible: true },
  { key: 'totalDuration', label: '总时长', type: 'total', group: 'business', prop: 'totalDuration', defaultVisible: true },
  { key: 'contactName', label: '联系人', type: 'text', group: 'business', prop: 'contactName', defaultVisible: true },
  { key: 'contactPhone', label: '联系电话', type: 'text', group: 'business', prop: 'contactPhone', defaultVisible: true },
  { key: 'remark', label: '备注', type: 'text', group: 'business', prop: 'remark', defaultVisible: false },
  { key: 'createTime', label: '创建时间', type: 'date', group: 'system', prop: 'createTime', defaultVisible: false },
  { key: 'updateTime', label: '更新时间', type: 'date', group: 'system', prop: 'updateTime', defaultVisible: false }
]

/**
 * 把列元数据数组构建为 columns 对象（合并 localStorage 偏好）。
 * ⚠️ 新上线的列不继承本地旧偏好：否则历史上「自动发现」出来的同名隐藏列会把新列
 *    永久压在隐藏态（表现为「后端加了列但界面看不到」）。存量列仍尊重用户本地显隐。
 */
function buildColumns(list) {
  let saved = {}
  try {
    saved = cache.local.getJSON(COLUMNS_STORAGE_KEY) || {}
  } catch (e) { /* 忽略本地存储异常 */ }
  let known = []
  try {
    known = cache.local.getJSON(COLUMNS_KNOWN_KEY) || []
  } catch (e) { /* 忽略本地存储异常 */ }
  const knownSet = new Set(Array.isArray(known) ? known : [])
  let dsShown = false
  try {
    dsShown = !!cache.local.getJSON(COLUMNS_DATASOURCE_SHOWN_KEY)
  } catch (e) { /* 忽略本地存储异常 */ }
  const obj = {}
  list.forEach(col => {
    const isNewColumn = !knownSet.has(col.key)
    let visible = isNewColumn ? !!col.defaultVisible : (saved[col.key] !== undefined ? !!saved[col.key] : !!col.defaultVisible)
    if (col.key === 'dataSource' && !dsShown) visible = true
    obj[col.key] = {
      key: col.key,
      label: col.label,
      type: col.type,
      group: col.group,
      prop: col.prop,
      visible
    }
  })
  columns.value = obj
  try {
    cache.local.setJSON(COLUMNS_KNOWN_KEY, list.map(c => c.key))
    if (!dsShown) cache.local.setJSON(COLUMNS_DATASOURCE_SHOWN_KEY, true)
  } catch (e) { /* 忽略本地存储异常 */ }
}

/** 从后端加载可显隐列元数据；接口不可用时降级到内置兜底清单 */
async function loadColumns() {
  try {
    const list = await getProjectColumns()
    if (Array.isArray(list) && list.length > 0) {
      buildColumns(list)
    } else {
      buildColumns(FALLBACK_COLUMNS)
    }
  } catch (e) {
    console.error('加载列配置失败，使用内置默认列', e)
    buildColumns(FALLBACK_COLUMNS)
  }
}
/** 列宽自适应：日期/数字/字典窄列，其余文本宽列 */
function colWidth(col) {
  if (col.type === 'date') return 110
  if (col.type === 'duration' || col.type === 'total' || col.type === 'dict') return 100
  if (col.type === 'dynamic') return 140
  return 140
}

/**
 * 在办超期行高亮（方案A：左色条 + 浅底纹 + 行尾徽标）。
 * overdueDays 由后端按工作日口径（安排日期 + 工期要求）回填，>0 即在办超期；
 * 口径唯一出处为驾驶舱服务，前端只负责染色，不做任何日期计算。
 */
function overdueRowClass({ row }) {
  return row && row.overdueDays > 0 ? 'row-overdue' : ''
}

/**
 * 字典列 → 字典项。
 * 后端 getListColumns 下发的 type='dict' 列不止「状态」，还有「项目来源」等，
 * 必须按 col.key 选字典，否则 dataSource 之类会拿项目状态字典去匹配而显示英文原值。
 * 项目来源字典（sql/14_add_project_source_dict.sql）未部署时用内置项兜底，
 * 避免退化成空白。
 */
/** 项目性质下拉选项：字典 proj_project_nature 优先，未部署时内置兜底（口径统一为「市场性任务」） */
const natureOptions = computed(() => {
  const dict = proj_project_nature.value || []
  if (dict.length) return dict
  return [
    { value: 'normal', label: '市场性任务' },
    { value: 'mandate', label: '指令性任务' }
  ]
})

/**
 * 委托单位性质下拉选项（字典 proj_client_unit_nature，见 sql/26_add_client_unit_nature.sql）。
 * 注意：与「项目性质」（常规 / 指令性任务）无关，二者独立。
 * 字典未部署时用内置项兜底，避免退化成空白。
 */
const clientUnitNatureOptions = computed(() => {
  const dict = proj_client_unit_nature.value || []
  if (dict.length) return dict
  return [
    { value: 'government', label: '政府机关' },
    { value: 'institution', label: '事业单位' },
    { value: 'state_owned', label: '国有企业' },
    { value: 'private', label: '民营企业' },
    { value: 'collective', label: '集体企业' },
    { value: 'foreign', label: '外资（含合资）' },
    { value: 'other', label: '其他' }
  ]
})

function dictOptionsFor(col) {
  if (col.key === 'dataSource') {
    return sourceOptions.value
  }
  if (col.key === 'projectNature') {
    const dict = proj_project_nature.value || []
    if (dict.length) return dict
    return [
      { value: 'normal', label: '市场性任务', elTagType: 'info' },
      { value: 'mandate', label: '指令性任务', elTagType: 'warning' }
    ]
  }
  if (col.key === 'clientUnitNature') {
    const dict = proj_client_unit_nature.value || []
    if (dict.length) return dict
    return [
      { value: 'government', label: '政府机关', elTagType: 'primary' },
      { value: 'institution', label: '事业单位', elTagType: 'success' },
      { value: 'state_owned', label: '国有企业', elTagType: 'warning' },
      { value: 'private', label: '民营企业', elTagType: 'info' },
      { value: 'collective', label: '集体企业', elTagType: '' },
      { value: 'foreign', label: '外资（含合资）', elTagType: '' },
      { value: 'other', label: '其他', elTagType: 'info' }
    ]
  }
  return proj_project_status.value
}

const title = ref("")
const total = ref(0)
const tableRef = ref(null)

/**
 * 跨页勾选：选中项目 id 集合（唯一真源）。
 * 背景：el-table 的 selection 依附于当前页数据行对象，翻页后数据整体替换 ⇒ 勾选被清空，
 *       导致「先在第 1 页勾几条、翻到第 2 页再勾几条」这种跨页批量操作根本做不了。
 * 方案：勾选状态改由本集合承载，每次列表刷新后按集合回显当前页勾选态 ⇒ 翻页 / 刷新不丢。
 */
const crossIds = ref([])
/** 跨页勾选行快照（id → row）：跨页后行对象已不在当前页数据中，需留档用于「含已办结」等判定 */
const selectedRowMap = new Map()
/** 回显 / 清空期间抑制 selection-change：否则这些内部动作会反噬累加回集合 */
let suppressSelectionChange = false

/** 当前生效的选中 id（只读取自跨页集合） */
const ids = computed(() => crossIds.value)
/** 当前生效的选中行：取自快照 Map，而非仅当前页数据 ⇒ 跨页后仍能判断状态 */
const currentSelection = computed(() =>
  crossIds.value.map(id => selectedRowMap.get(id)).filter(Boolean)
)
/** 非「恰好选中 1 条」→ 禁用修改 */
const single = computed(() => currentSelection.value.length !== 1)
/** 未选中任何行 → 禁用批量按钮 */
const multiple = computed(() => currentSelection.value.length === 0)

/** 全选模式：已选择「全部筛选结果」（跨全部页），批量标记改为按条件执行 */
const selectAllMode = ref(false)
/** 当前页整页被勾选、且筛选结果多于当前页 ⇒ 引导升级为全选模式 */
const showSelectAllHint = computed(() => {
  return projectList.value.length > 0
    && projectList.value.every(r => crossIds.value.includes(r.id))
    && (total.value || 0) > projectList.value.length
})
function enterSelectAllMode() { selectAllMode.value = true }
function exitSelectAllMode() {
  selectAllMode.value = false
  clearSelection()
}
/** 已办结项目非超管不可删除：勾选范围含已办结且非超管 → 禁用删除按钮（删除会级联清 7 张表，维持限制） */
const deleteDisabledByClosed = computed(() =>
  currentSelection.value.some(r => r.status === 'closed') && !checkRole(['admin'])
)
const categoryOptions = ref([])
const subCategoryOptions = computed(() => {
  const list = []
  for (const parent of categoryOptions.value) {
    if (parent.children && parent.children.length) {
      for (const child of parent.children) {
        list.push({ id: child.id, label: child.name, linkRule: child.linkRule || 0 })
      }
    }
  }
  return list
})
const relatedCandidates = ref([])
/** 关联定线编号输入框文本（自由输入：命中候选存 id，否则原文即所输） */
const relatedCodeInput = ref('')

/** 依据 form.relatedProjectId / relatedProjectCodeText 反向同步输入框文本（编辑回显） */
function syncRelatedCodeInput() {
  if (form.value.relatedProjectId != null && form.value.relatedProjectId !== '') {
    const hit = relatedCandidates.value.find(c => c.id === form.value.relatedProjectId)
    relatedCodeInput.value = hit
      ? hit.projectCode
      : (form.value.relatedProjectCode || form.value.relatedProjectCodeText || String(form.value.relatedProjectId))
  } else {
    relatedCodeInput.value = form.value.relatedProjectCodeText || ''
  }
}

/** 重新触发关联定线编号校验（必填时即时反馈） */
function revalidateRelated() {
  if (!relatedFieldVisible.value) return
  const f = proxy.$refs['projectRef']
  if (f) f.validateField('relatedProjectId', () => {})
}

/** 提交输入框文本：命中候选 -> 存 id；否则 -> 存手工文本（手输即所输，无需点下拉） */
function commitRelatedInput() {
  const v = String(relatedCodeInput.value == null ? '' : relatedCodeInput.value).trim()
  if (!v) {
    form.value.relatedProjectId = undefined
    form.value.relatedProjectCodeText = undefined
    relatedCodeInput.value = ''
    revalidateRelated()
    return
  }
  const hit = relatedCandidates.value.find(c => String(c.projectCode) === v)
  if (hit) {
    form.value.relatedProjectId = hit.id
    form.value.relatedProjectCodeText = undefined
  } else {
    form.value.relatedProjectId = undefined
    form.value.relatedProjectCodeText = v
  }
  revalidateRelated()
}

/** 选中下拉里的候选项目 */
function onRelatedSelect(item) {
  if (item && item.id != null) {
    form.value.relatedProjectId = item.id
    form.value.relatedProjectCodeText = undefined
    relatedCodeInput.value = item.value
    revalidateRelated()
  } else {
    commitRelatedInput()
  }
}

/** 关联定线编号自动补全建议（按编号/名称过滤） */
function fetchRelatedSuggestions(query, cb) {
  const q = String(query || '').trim().toLowerCase()
  const list = (relatedCandidates.value || []).filter(c => {
    if (!q) return true
    return String(c.projectCode || '').toLowerCase().includes(q) ||
      String(c.projectName || '').toLowerCase().includes(q)
  })
  cb(list.map(c => ({ value: c.projectCode, id: c.id, projectName: c.projectName })))
}
/** 关联定线编号校验（必填时）：已选系统项目 或 手工输入编号，二者有其一即通过 */
function validateRelated(rule, value, callback) {
  const hasId = form.value.relatedProjectId != null && form.value.relatedProjectId !== ''
  const hasText = !!(form.value.relatedProjectCodeText && String(form.value.relatedProjectCodeText).trim())
  if (hasId || hasText) callback()
  else callback(new Error('请选择或输入关联定线编号'))
}
const currentSubCategory = computed(() => {
  return subCategoryOptions.value.find(item => item.label === form.value.engineeringProject)
})
const relatedFieldVisible = computed(() => {
  return currentSubCategory.value && currentSubCategory.value.linkRule > 0
})
const relatedFieldRequired = computed(() => {
  return currentSubCategory.value && currentSubCategory.value.linkRule === 2
})
const leaderOptions = ref([])
const contractOptions = ref([])
const contractLoading = ref(false)

/** 合同下拉展示：编号 + 名称（【编号】名称；缺失部分自动省略） */
function fmtContractOption(c) {
  const no = (c.contractNo || '').trim()
  const name = (c.contractName || '').trim()
  if (no && name) return '【' + no + '】' + name
  return no || name || '-'
}

const dateRange = ref([])
const assignDateRange = ref([])
const advancedVisible = ref(false)
const statusCounts = ref({})
const savedSchemes = ref([])
const saveSchemeVisible = ref(false)
const schemeName = ref("")
const currentSchemeName = ref("")
const clientUnitOptions = ref([])
const taskListOpen = ref(false)
const taskLoading = ref(false)
const taskListData = ref([])
const currentProjectName = ref("")

// 状态变更
const statusOpen = ref(false)
const currentRow = ref({})
const targetStatus = ref("")

// 首笔付款
const firstPaymentExpanded = ref(true)
const selectedContractClientUnit = ref("")

const STATUS_FLOW = {
   "ongoing": ["closed"],
   "closed": ["archived"],
   "archived": [],
}
const allowedStatuses = computed(() => {
   const flow = STATUS_FLOW[currentRow.value.status] || []
   return flow.map(s => {
      const dict = (proj_project_status.value || []).find(d => d.value === s)
      return { label: dict ? dict.label : s, value: s }
   })
})

// 状态胶囊数据（字典 + 计数）
const statusCapsules = computed(() => {
  const dict = proj_project_status.value || []
  const total = Object.values(statusCounts.value).reduce((sum, c) => sum + (Number(c) || 0), 0)
  const items = [{ label: '全部', value: undefined, count: total }]
  dict.forEach(d => {
    items.push({ label: d.label, value: d.value, count: statusCounts.value[d.value] || 0 })
  })
  return items
})

// 快捷时间按钮
const quickDateBtns = [
   { label: '今天', range: () => { const d = fmt(new Date()); return [d, d] } },
   { label: '本周', range: () => { const d = new Date(); const day = d.getDay(); const mon = new Date(d); mon.setDate(d.getDate() - (day === 0 ? 6 : day - 1)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6); return [fmt(mon), fmt(sun)] } },
   { label: '本月', range: () => [fmt(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), fmt(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))] },
   { label: '近7天', range: () => { const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - 6); return [fmt(start), fmt(end)] } },
   { label: '近30天', range: () => { const end = new Date(); const start = new Date(end); start.setDate(end.getDate() - 29); return [fmt(start), fmt(end)] } },
]

// 区域粘贴
const pasteOpen = ref(false)
const pasteText = ref("")

// OA 项目同步
function oaDateStr(offsetDays) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const oaSyncOpen = ref(false)
const oaSyncStatus = ref({ enabled: false, running: null, latest: null })
const oaSyncItems = ref([])
const oaSyncBatches = ref([])
const oaStatusLoading = ref(false)
const oaBatchesLoading = ref(false)
const oaItemsLoading = ref(false)
const oaTestLoading = ref(false)
const oaSyncLoading = ref(false)
const oaActiveTab = ref('batches')
const oaSyncRange = ref([])
const oaBatchRange = ref([oaDateStr(-6), oaDateStr(0)])
const oaSelectedBatchLabel = ref('最近批次明细')
const oaCategoryOverview = ref({ mappings: [], unmapped: [], pendingBackfillCount: 0 })
const oaMappingLoading = ref(false)
const oaMappingSaving = ref(false)
const oaBackfillLoading = ref(false)
const oaMappingForm = reactive({ id: null, oaCategoryName: '', categoryId: null, remark: '' })
const pasteRows = ref([])
const pasteHeaders = ref([])
const fieldOptions = [
   { label: "工程编号", value: "projectCode" },
   { label: "项目名称", value: "projectName" },
   { label: "项目类别", value: "engineeringProject" },
   { label: "委托单位", value: "clientUnit" },
   { label: "联系人", value: "contactName" },
   { label: "联系电话", value: "contactPhone" },
   { label: "工程地点", value: "projectLocation" },
   { label: "安排日期", value: "assignDate" },
   { label: "负责人", value: "leaderNames" },
   { label: "备注", value: "remark" },
]

/**
 * 粘贴时的「固定顺序」默认列映射（方案A）。
 * 用户从 Excel 复制的字段顺序：
 *   1 工程编号  2 委托单位  3 联系人  4 联系电话  5 项目类别  6 工程地点  7 作业部门(跳过)  8 下达日期
 * 下标 6（作业部门）不在导入范围内，映射为空字符串表示「忽略该列」。
 */
const PASTE_DEFAULT_MAP = [
   "projectCode",        // 1 工程编号
   "clientUnit",         // 2 委托单位
   "contactName",        // 3 联系人
   "contactPhone",       // 4 联系电话
   "engineeringProject", // 5 项目类别
   "projectLocation",    // 6 工程地点
   "",                   // 7 作业部门 —— 不导入，忽略
   "assignDate",         // 8 下达日期 → 安排日期
]

// 基于 ids 计算当前页选中状态
// ⚠️ el-checkbox 的取值是 props.modelValue ?? selfModel：若 modelValue 为 undefined，
//    会回落到组件内部残留状态（用户上次点击时写下的 true）⇒ clearSelection() 后旧行仍显示勾选。
//    因此模板里必须传恒布尔：:model-value="!!checkedMap[row.id]"，否则会出现「表头已清空、行还勾着」。
const checkedMap = computed(() => {
  const map = {}
  ids.value.forEach(id => { map[id] = true })
  return map
})
const isAllChecked = computed(() => {
  return projectList.value.length > 0 && projectList.value.every(row => ids.value.includes(row.id))
})
const isIndeterminate = computed(() => {
  const len = projectList.value.filter(row => ids.value.includes(row.id)).length
  return len > 0 && len < projectList.value.length
})

const data = reactive({
  form: {},
  queryParams: {
    pageNum: 1,
    pageSize: 10,
    keyword: undefined,
    status: undefined,
    projectCategoryId: undefined,
    leaderId: undefined,
    contractId: undefined,
    projectCode: undefined,
    contactName: undefined,
    projectLocation: undefined,
    clientUnit: undefined,
    clientUnitNature: undefined,
    assignDateBegin: undefined,
    assignDateEnd: undefined,
    contractStatus: undefined,
    overdue: undefined,
    projectNature: undefined,
    dataSource: undefined,
    closeDateBegin: undefined,
    closeDateEnd: undefined,
    projectCategoryIds: [],
    categoryIncludeNull: undefined,
    lineSetUnverified: undefined,
    lineSetVerified: undefined,
    relatedLineSetCode: undefined
  },
  rules: {
    projectCode: [{ required: true, message: "工程编号不能为空", trigger: "blur" }]
  }
})

const { queryParams, form, rules } = toRefs(data)

/** 首笔付款智能建议：根据合同金额给出提醒 */
const firstPaymentAdvice = computed(() => {
  const amt = form.value.firstPaymentAmount
  if (!amt || amt <= 0) return null
  const contract = contractOptions.value.find(c => c.id === form.value.contractId)
  if (!contract || !contract.contractAmount) return null
  const pct = (amt / contract.contractAmount * 100).toFixed(1)
  if (pct < 30) return { type: 'warning', text: '⚠ 首付占比 ' + pct + '%，偏低（建议≥30%）' }
  if (pct > 90) return { type: 'warning', text: '⚠ 首付占比 ' + pct + '%，偏高' }
  return { type: 'success', text: '✓ 首付占比 ' + pct + '%，合理' }
})

/** 选择合同时自动带出委托单位作为付款单位 */
watch(() => form.value.contractId, (newVal) => {
  if (newVal) {
    const contract = contractOptions.value.find(c => c.id === newVal)
    selectedContractClientUnit.value = contract ? (contract.clientUnit || '') : ''
    // 仅在新增模式且未手动填写付款单位时自动填充
    if (!form.value.id && (!form.value.firstPaymentUnit || form.value.firstPaymentUnit === '')) {
      form.value.firstPaymentUnit = contract ? (contract.clientUnit || '') : ''
    }
  } else {
    selectedContractClientUnit.value = ''
  }
})

/** 表单总时长展示：进行中按"安排日期→今天"实时计算工作日（含头含尾）；办结/归档固定显示存储值 */
const formDuration = ref(null)
const durationLoading = ref(false)
const durationDisplay = computed(() => {
  const st = form.value.status
  if (st === 'closed' || st === 'archived') {
    return form.value.totalDuration != null ? form.value.totalDuration + ' 天（已固定）' : '-'
  }
  if (!form.value.assignDate) return '-'
  if (durationLoading.value) return '计算中...'
  return formDuration.value != null ? formDuration.value + ' 天' : '-'
})

/** 实时刷新表单总时长（工作日，自动排除周末/法定节假日） */
function refreshFormDuration() {
  formDuration.value = null
  const st = form.value.status
  if (st === 'closed' || st === 'archived') return
  if (!form.value.assignDate) return
  durationLoading.value = true
  countWorkdays(form.value.assignDate, new Date())
    .then(v => { formDuration.value = v })
    .catch(err => { console.error('[项目总时长] 计算失败', err) })
    .finally(() => { durationLoading.value = false })
}

watch(() => form.value.assignDate, refreshFormDuration)

/** 项目类别变化时加载关联定线候选项目 */
watch(() => form.value.engineeringProject, (val) => {
  if (val && relatedFieldVisible.value) {
    relatedCandidates.value = []
    getRelatedCandidates(val).then(res => {
      relatedCandidates.value = res.data || []
    }).catch(() => {
      relatedCandidates.value = []
    })
  } else {
    form.value.relatedProjectId = undefined
    form.value.relatedProjectCodeText = undefined
    relatedCandidates.value = []
    relatedCodeInput.value = ''
  }
})

/** 模糊搜索合同（keyword 后端 OR 匹配：编号/名称/委托单位/联系人）
 *  说明：委托单位(client_unit) 早在后端 keyword 条件里参与 ilike 匹配，
 *  前端此前只在占位符写"名称/编号"、下拉项也不展示委托单位，
 *  导致用户以为不支持按委托单位查。现已在下拉项补出委托单位，命中一目了然。 */
function searchContracts(query) {
  contractLoading.value = true
  const params = { pageNum: 1, pageSize: 50 }
  const kw = (query || '').trim()
  if (kw) {
    params.keyword = kw
  }
  listContract(params).then(response => {
    contractOptions.value = response.rows || []
    contractLoading.value = false
  }).catch(() => { contractLoading.value = false })
}

/** 下拉框展开时加载合同列表 */
function onContractVisibleChange(visible) {
  if (visible && contractOptions.value.length === 0) {
    searchContracts("")
  }
}

/** 查询项目列表 */
function getList() {
  loading.value = true
  proxy.addDateRange(queryParams.value, dateRange.value)
  const params = { ...queryParams.value }
  // 项目类别多选：数组 → 逗号串。
  // tansParams 会把数组拼成 projectCategoryIds[0]=31 这种索引形式，后端 Long[] 绑定不稳；
  // 改为逗号串，与「类别画像下钻」现有口径一致（index.vue 里也是 join(',')）。
  params.projectCategoryIds = Array.isArray(params.projectCategoryIds) && params.projectCategoryIds.length
    ? params.projectCategoryIds.join(',')
    : undefined
  listProject(params).then(response => {
    // 越界保护：修改/删除后当前查询结果变少，若当前页码超出总页数，
    // 主动回到第 1 页（element-plus 分页组件默认会自动跳到最后一页，造成"保存后跳到最后页"的错觉）
    const maxPage = Math.max(1, Math.ceil((response.total || 0) / queryParams.value.pageSize))
    if (queryParams.value.pageNum > maxPage) {
      queryParams.value.pageNum = 1
      getList()
      return
    }
    projectList.value = response.rows
    total.value = response.total
    loading.value = false
    // 数据整体替换后必须重置 el-table 内部 selection：它不会自动跟随新数据，
    // 残留引用会错位套到新行上（表现为"删除/翻页后某些记录莫名被勾选"）。
    // 重置后按跨页集合回显 ⇒ 翻页 / 刷新都不丢勾选。
    nextTick(() => restoreSelection())
    refreshRowDurations()
  })
  fetchStatusCounts()
}

/** 列表进行中项目：按"安排日期→今天"实时计算工作日总时长（办结/归档不计算，显示存储值）
 *  日历数据整页只拉一次（取最早安排日期→今天），再逐行复用 ⇒ 避免 N 行发 N 个请求 */
async function refreshRowDurations() {
  const rows = projectList.value || []
  const targets = []
  rows.forEach(r => {
    if (r.status === 'closed' || r.status === 'archived') return
    if (!r.assignDate) {
      r._duration = null
      return
    }
    r._duration = null // 先显示"计算中..."
    targets.push(r)
  })
  if (targets.length === 0) return
  const res = await batchCountWorkdays(targets.map(r => r.assignDate), new Date())
  targets.forEach(r => {
    const v = res.get(r.assignDate)
    r._duration = v != null ? v : (r.totalDuration != null ? r.totalDuration : null)
  })
}

/** 加载状态统计数据 */
function fetchStatusCounts() {
  getProjectStatusCounts().then(response => {
    const counts = {}
    const list = response.data || []
    list.forEach(item => { counts[item.status] = Number(item.cnt) || 0 })
    statusCounts.value = counts
  }).catch(() => {})
}

/** 状态胶囊点击切换 */
function toggleStatus(val) {
  if (queryParams.value.status === val) {
    queryParams.value.status = undefined
  } else {
    queryParams.value.status = val
  }
  handleQuery()
}

/** 已定未验快捷胶囊：类别为「管线定线」且未被其他项目关联 */
function toggleLineSetUnverified() {
  const active = queryParams.value.lineSetUnverified !== 'true'
  queryParams.value.lineSetUnverified = active ? 'true' : undefined
  if (active) queryParams.value.lineSetVerified = undefined
  handleQuery()
}

/** 已定已验快捷胶囊：类别为「管线定线」且已被其他项目关联 */
function toggleLineSetVerified() {
  const active = queryParams.value.lineSetVerified !== 'true'
  queryParams.value.lineSetVerified = active ? 'true' : undefined
  if (active) queryParams.value.lineSetUnverified = undefined
  handleQuery()
}

/** 安排日期变化 */
function onAssignDateChange(val) {
  if (val && val.length === 2) {
    queryParams.value.assignDateBegin = val[0]
    queryParams.value.assignDateEnd = val[1]
  } else {
    queryParams.value.assignDateBegin = undefined
    queryParams.value.assignDateEnd = undefined
  }
}

/** 办结日期变化 */
const closeDateRange = ref([])
function onCloseDateChange(val) {
  if (val && val.length === 2) {
    queryParams.value.closeDateBegin = val[0]
    queryParams.value.closeDateEnd = val[1]
  } else {
    queryParams.value.closeDateBegin = undefined
    queryParams.value.closeDateEnd = undefined
  }
}

/**
 * 项目类别多选变化（2026-10-27 由单选改为多选）。
 * 只清「单选值」与下钻带入的 categoryIncludeNull，不动 v-model 自身的 projectCategoryIds ——
 * 它会由 el-select 先写好再触发本回调，在这里清等于把用户刚选的清空。
 */
function onCategoryFilterChange() {
  queryParams.value.projectCategoryId = undefined
  queryParams.value.categoryIncludeNull = undefined
  handleQuery()
}

/**
 * 已从高级筛选面板下线的字段（2026-10-27 移除：委托单位性质 / 联系人 / 录入日期；项目来源于 2026-12-25 恢复上线）。
 *
 * <p>⚠️ 旧筛选方案存在 localStorage（proj_filter_schemes），里面可能仍带这些值。
 * 加载时若不过滤，界面上已经没有入口、用户看不到，查询却照样带上条件 ——
 * 结果对不上界面。与报表筛选处理旧方案的口径一致：直接丢弃。</p>
 */
const RETIRED_FILTER_KEYS = ['clientUnitNature', 'contactName',
  'newDateBegin', 'newDateEnd', '_newDateRange']

/** 快捷时间按钮 */
function setQuickDate(rangeFn) {
  const range = rangeFn()
  if (range) {
    assignDateRange.value = range
    onAssignDateChange(range)
    handleQuery()
  }
}

/** 筛选方案：保存当前 */
function saveScheme() {
  const name = (schemeName.value || '').trim()
  if (!name) { proxy.$modal.msgWarning('请输入方案名称'); return }
  const scheme = {}
  Object.keys(queryParams.value).forEach(k => {
    const v = queryParams.value[k]
    if (v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && v.length === 0)) {
      scheme[k] = v
    }
  })
  if (dateRange.value && dateRange.value.length === 2) {
    scheme._dateRange = [...dateRange.value]
  }
  if (assignDateRange.value && assignDateRange.value.length === 2) {
    scheme._assignDateRange = [...assignDateRange.value]
  }
  if (closeDateRange.value && closeDateRange.value.length === 2) {
    scheme._closeDateRange = [...closeDateRange.value]
  }
  const schemes = [...savedSchemes.value]
  const idx = schemes.findIndex(s => s.name === name)
  if (idx >= 0) { schemes[idx] = { name, params: scheme } }
  else { schemes.push({ name, params: scheme }) }
  localStorage.setItem('proj_filter_schemes', JSON.stringify(schemes))
  savedSchemes.value = schemes
  saveSchemeVisible.value = false
  schemeName.value = ''
  currentSchemeName.value = name
  proxy.$modal.msgSuccess('方案已保存')
}

/** 筛选方案：加载 */
function loadSavedScheme(name) {
  const scheme = savedSchemes.value.find(s => s.name === name)
  if (!scheme) return
  const p = scheme.params
  Object.keys(queryParams.value).forEach(k => {
    if (k === 'pageNum' || k === 'pageSize') return
    queryParams.value[k] = undefined
  })
  Object.entries(p).forEach(([k, v]) => {
    if (k.startsWith('_')) return
    // 已下线字段（界面无入口）直接丢弃，避免"看不见却生效"
    if (RETIRED_FILTER_KEYS.includes(k)) return
    queryParams.value[k] = v
  })
  if (p._dateRange) dateRange.value = [...p._dateRange]
  else dateRange.value = []
  if (p._assignDateRange) {
    assignDateRange.value = [...p._assignDateRange]
    onAssignDateChange(assignDateRange.value)
  } else {
    assignDateRange.value = []
    queryParams.value.assignDateBegin = undefined
    queryParams.value.assignDateEnd = undefined
  }
  if (p._closeDateRange) {
    closeDateRange.value = [...p._closeDateRange]
    onCloseDateChange(closeDateRange.value)
  } else {
    closeDateRange.value = []
    queryParams.value.closeDateBegin = undefined
    queryParams.value.closeDateEnd = undefined
  }
  handleQuery()
  currentSchemeName.value = name
}

/** 筛选方案：删除 */
function deleteScheme(name) {
  const schemes = savedSchemes.value.filter(s => s.name !== name)
  localStorage.setItem('proj_filter_schemes', JSON.stringify(schemes))
  savedSchemes.value = schemes
  if (currentSchemeName.value === name) currentSchemeName.value = ''
  proxy.$modal.msgSuccess('方案已删除')
}

/** 加载已保存的筛选方案 */
function loadSavedSchemes() {
  try {
    const raw = localStorage.getItem('proj_filter_schemes')
    if (raw) savedSchemes.value = JSON.parse(raw)
  } catch (e) { /* ignore */ }
}

/** 加载高级筛选下拉选项（委托单位去重列表） */
function loadDistinctValues() {
  getDistinctValues('client_unit').then(res => {
    clientUnitOptions.value = (res.data || []).filter(Boolean)
  }).catch(() => {})
}

/** 加载类别树 */
function loadCategoryTree() {
  categoryTreeselectFull().then(response => {
    categoryOptions.value = response.data
  })
}

/** 加载项目负责人下拉选项：在职项目经理 ∪ 项目已有负责人（含离职，打标记） */
function loadLeaderList() {
  getLeaderOptions().then(res => {
    leaderOptions.value = res.data || []
  }).catch(() => {})
}

/** 负责人选项文案：离职用户追加「已离职」标记 */
function leaderLabel(u) {
  return u.status === '1' ? `${u.nickName}（已离职）` : u.nickName
}

/** 负责人变化联动安排日期：首次选人填当前日期（仅空时填，不覆盖手填）；清空负责人则清空安排日期 */
function onLeaderChange(val) {
  if (val && val.length > 0) {
    if (!form.value.assignDate) {
      form.value.assignDate = proxy.parseTime(new Date(), '{y}-{m}-{d}')
    }
  } else {
    form.value.assignDate = undefined
  }
}

/** 类别树节点过滤（只展示小类可选，大类不可选） */
function filterCategoryNode(value, data) {
  if (!value) return true
  return data.label.indexOf(value) !== -1
}

/** 表单重置 */
function reset() {
  form.value = {
    id: undefined,
    projectCode: undefined,
    projectName: undefined,
    engineeringProject: undefined,
    relatedProjectId: undefined,
    relatedProjectCodeText: undefined,
    clientUnit: undefined,
    clientUnitNature: undefined,
    contactName: undefined,
    contactPhone: undefined,
    projectLocation: undefined,
    contractId: undefined,
    status: "ongoing",
    // 办结时间：仅已办结 / 已归档项目显示并可改，新增时不存在
    closeTime: undefined,
    leaderIds: [],
    assignDate: undefined,
    durationRequire: undefined,
    totalDuration: undefined,
    remark: undefined,
    // 首笔付款
    firstPaymentAmount: undefined,
    firstPaymentTime: undefined,
    firstPaymentUnit: undefined,
    firstPaymentMethod: undefined
  }
  proxy.resetForm("projectRef")
  relatedCodeInput.value = ''
  firstPaymentExpanded.value = true
  selectedContractClientUnit.value = ""
  originCloseTime = ''
  originFinance = { contractId: undefined, assignDate: undefined, leaderIds: [] }
  closeTimeDurationHint.value = null
}

/** 搜索按钮操作 */
function handleQuery() {
  queryParams.value.pageNum = 1
  // 筛选条件变化 ⇒ 结果集已变，跨页勾选必须清空（否则会误操作到看不见的行）
  selectAllMode.value = false
  clearSelection()
  // 用户主动清空工程编号 / 重置筛选 ⇒ 退出通知定位态
  if (!queryParams.value.projectCode) notify.clearPin()
  // 同步工程编号到全局记忆（含清空）
  searchMemory.setProjectCode(queryParams.value.projectCode)
  getList()
}

/** 通知定位横幅「查看全部项目」：清除单项目筛选与全局记忆，无需刷新页面 */
function clearNotifyPin() {
  notify.clearPin()
  queryParams.value.projectCode = undefined
  handleQuery()
}

/** 重置按钮操作 */
function resetQuery() {
  dateRange.value = []
  assignDateRange.value = []
  queryParams.value.keyword = undefined
  queryParams.value.status = undefined
  queryParams.value.projectCategoryId = undefined
  queryParams.value.leaderId = undefined
  queryParams.value.contractId = undefined
  queryParams.value.projectCode = undefined
  queryParams.value.contactName = undefined
  queryParams.value.projectLocation = undefined
  queryParams.value.clientUnit = undefined
  queryParams.value.clientUnitNature = undefined
  queryParams.value.assignDateBegin = undefined
  queryParams.value.assignDateEnd = undefined
  queryParams.value.contractStatus = undefined
  queryParams.value.overdue = undefined
  queryParams.value.projectNature = undefined
  queryParams.value.dataSource = undefined
  queryParams.value.closeDateBegin = undefined
  queryParams.value.closeDateEnd = undefined
  closeDateRange.value = []
  queryParams.value.projectCategoryIds = []
  queryParams.value.categoryIncludeNull = undefined
  queryParams.value.lineSetUnverified = undefined
  queryParams.value.lineSetVerified = undefined
  queryParams.value.relatedLineSetCode = undefined
  currentSchemeName.value = ''
  handleQuery()
}

/**
 * 单行勾选切换：直接改跨页集合，再同步 el-table 内部选中态。
 * ⚠️ 不再监听 selection-change 作为数据源——它只覆盖当前页，
 *    翻页即丢，无法满足跨页批量操作。
 */
function toggleRow(row) {
  const i = crossIds.value.indexOf(row.id)
  const willSelect = i < 0
  if (willSelect) {
    crossIds.value.push(row.id)
    selectedRowMap.set(row.id, row)
  } else {
    crossIds.value.splice(i, 1)
    selectedRowMap.delete(row.id)
  }
  suppressSelectionChange = true
  try {
    tableRef.value?.toggleRowSelection(row, willSelect)
  } finally {
    nextTick(() => { suppressSelectionChange = false })
  }
}

/** 全选切换：仅作用于当前页，跨页集合里其它页的勾选保留 */
function handleCheckAll(checked) {
  suppressSelectionChange = true
  try {
    projectList.value.forEach(row => {
      const i = crossIds.value.indexOf(row.id)
      if (checked && i < 0) {
        crossIds.value.push(row.id)
        selectedRowMap.set(row.id, row)
      } else if (!checked && i >= 0) {
        crossIds.value.splice(i, 1)
        selectedRowMap.delete(row.id)
      }
      tableRef.value?.toggleRowSelection(row, checked)
    })
  } finally {
    nextTick(() => { suppressSelectionChange = false })
  }
}

/**
 * 清空跨页勾选（表格内部选中态一并清）。
 * ⚠️ 列表刷新后必须调用：el-table 不会自动跟随数据替换，残留引用会错位套到新行上
 *    （表现为「删除后后续记录自动被勾选」，甚至引发误删）。
 */
function clearSelection() {
  suppressSelectionChange = true
  try {
    tableRef.value?.clearSelection()
    crossIds.value = []
    selectedRowMap.clear()
  } finally {
    nextTick(() => { suppressSelectionChange = false })
  }
}

/** 列表刷新后按跨页集合回显当前页勾选态 */
function restoreSelection() {
  if (!crossIds.value.length) return
  suppressSelectionChange = true
  try {
    projectList.value.forEach(row => {
      if (crossIds.value.includes(row.id)) tableRef.value?.toggleRowSelection(row, true)
    })
  } finally {
    nextTick(() => { suppressSelectionChange = false })
  }
}

/** 提示条「清空」：与 clearSelection 等价，单独暴露给模板语义更清楚 */
function clearCrossSelection() {
  clearSelection()
}

// ==================== 指令性任务（项目性质 / 委托单位规则） ====================
const mandateRuleOpen = ref(false)
const mandateRuleLoading = ref(false)
const mandateSubmitLoading = ref(false)
const mandateApplyLoading = ref(false)
const mandateAutoLoading = ref(false)
const mandateRules = ref([])
const mandateNewKeyword = ref('')
const mandateAutoMatch = ref(true)
const mandatePreviewData = ref({})

/** 规则列表 + 预览统计（并行加载） */
function loadMandateRules() {
  mandateRuleLoading.value = true
  Promise.all([mandateRuleList(), mandatePreview()]).then(([r1, r2]) => {
    mandateRules.value = r1.data || []
    mandatePreviewData.value = r2.data || {}
    mandateAutoMatch.value = mandatePreviewData.value.autoMatch !== false
  }).catch(() => { mandateRules.value = [] }).finally(() => { mandateRuleLoading.value = false })
}

/** 打开 OA 同步弹窗 */
function openOaSync() {
  oaSyncOpen.value = true
  loadOaSyncStatus()
}

async function loadOaSyncStatus() {
  oaStatusLoading.value = true
  try {
    const res = await getOaSyncStatus()
    oaSyncStatus.value = res.data || { enabled: false, running: null, latest: null }
    const latest = oaSyncStatus.value.latest
    if (latest && latest.id) {
      await loadOaSyncItems(latest.id, '最近批次明细')
    } else {
      oaSyncItems.value = []
      oaSelectedBatchLabel.value = '暂无同步明细'
    }
    await Promise.all([loadOaSyncBatches(), loadOaCategoryMappings()])
  } finally {
    oaStatusLoading.value = false
  }
}

async function loadOaSyncBatches() {
  oaBatchesLoading.value = true
  try {
    const range = oaBatchRange.value || []
    const res = await getOaSyncBatches({
      dateFrom: range[0] || undefined,
      dateTo: range[1] || undefined,
      limit: 50
    })
    oaSyncBatches.value = Array.isArray(res) ? res : (res && res.data) || []
  } catch (e) {
    oaSyncBatches.value = []
  } finally {
    oaBatchesLoading.value = false
  }
}

async function loadOaSyncItems(batchId, label) {
  if (!batchId) return
  oaItemsLoading.value = true
  if (label) oaSelectedBatchLabel.value = label
  try {
    const res = await getOaSyncItems({ batchId, limit: 500 })
    oaSyncItems.value = Array.isArray(res) ? res : (res && res.data) || []
  } finally {
    oaItemsLoading.value = false
  }
}

function onOaTabChange(name) {
  if (name === 'batches') loadOaSyncBatches()
  if (name === 'mappings') loadOaCategoryMappings()
}

async function onOaBatchRowClick(row) {
  await loadOaSyncItems(row.id, `批次 #${row.id}（${row.dateFrom || ''} ~ ${row.dateTo || ''}，${row.triggerType === 'schedule' ? '定时' : '手动'}）`)
  oaActiveTab.value = 'items'
}

async function handleTestOaConnection() {
  oaTestLoading.value = true
  try {
    const res = await testOaConnection()
    proxy.$modal.msgSuccess((res.data && res.data.message) || res.msg || 'OA 连接成功')
  } finally {
    oaTestLoading.value = false
  }
}

async function runOaSync(query) {
  if (oaSyncLoading.value) return
  oaSyncLoading.value = true
  try {
    const res = await triggerOaSync(query)
    proxy.$modal.msgSuccess((res.data && res.data.message) || res.msg || 'OA 同步完成')
    await loadOaSyncStatus()
    getList()
  } finally {
    oaSyncLoading.value = false
  }
}

function runOaSyncRange() {
  const range = oaSyncRange.value || []
  if (range.length !== 2 || !range[0] || !range[1]) {
    proxy.$modal.msgWarning('请选择补同步时间段')
    return
  }
  runOaSync({ dateFrom: range[0], dateTo: range[1] })
}

async function loadOaCategoryMappings() {
  oaMappingLoading.value = true
  try {
    const res = await getOaCategoryMappings()
    const data = (res && res.data) || {}
    oaCategoryOverview.value = {
      mappings: data.mappings || [],
      unmapped: data.unmapped || [],
      pendingBackfillCount: data.pendingBackfillCount || 0
    }
  } catch (e) {
    oaCategoryOverview.value = { mappings: [], unmapped: [], pendingBackfillCount: 0 }
  } finally {
    oaMappingLoading.value = false
  }
}

function fillOaMappingForm(row) {
  oaMappingForm.id = row.id
  oaMappingForm.oaCategoryName = row.oaCategoryName
  oaMappingForm.categoryId = row.categoryId
  oaMappingForm.remark = row.remark || ''
}

async function handleSaveOaMapping() {
  if (!oaMappingForm.oaCategoryName || !oaMappingForm.categoryId) {
    proxy.$modal.msgWarning('请填写 OA 类别名并选择系统项目类别')
    return
  }
  oaMappingSaving.value = true
  try {
    await saveOaCategoryMapping({ ...oaMappingForm })
    proxy.$modal.msgSuccess('映射已保存')
    Object.assign(oaMappingForm, { id: null, oaCategoryName: '', categoryId: null, remark: '' })
    await loadOaCategoryMappings()
  } catch (e) {
    proxy.$modal.msgError((e && e.message) || '保存失败')
  } finally {
    oaMappingSaving.value = false
  }
}

async function handleDeleteOaMapping(row) {
  await proxy.$modal.confirm(`确认删除「${row.oaCategoryName}」的类别映射？`)
  await deleteOaCategoryMapping(row.id)
  proxy.$modal.msgSuccess('已删除')
  await loadOaCategoryMappings()
}

async function handleBackfillOaCategories() {
  oaBackfillLoading.value = true
  try {
    const res = await backfillOaCategories()
    proxy.$modal.msgSuccess(`已回填 ${(res && res.data) || 0} 条项目类别`)
    await loadOaCategoryMappings()
    getList()
  } finally {
    oaBackfillLoading.value = false
  }
}

function oaBatchStatusType(status) {
  return ({ SUCCESS: 'success', PARTIAL: 'warning', FAILED: 'danger', RUNNING: 'primary' })[status] || 'info'
}

function oaBatchStatusText(status) {
  return ({ SUCCESS: '成功', PARTIAL: '部分成功', FAILED: '失败', RUNNING: '进行中', DRY_RUN: '试运行' })[status] || status
}

function oaItemStatusType(status, message) {
  if (message && message.indexOf('未配置映射') >= 0) return 'warning'
  return ({ INSERTED: 'success', INSERTED_UNMAPPED: 'warning', DRY_RUN: 'primary', SKIPPED: 'info', FAILED: 'danger' })[status] || 'info'
}

function oaItemStatusText(status) {
  return ({ INSERTED: '同步成功', INSERTED_UNMAPPED: '已入库·待映射', DRY_RUN: '试运行', SKIPPED: '跳过', FAILED: '失败' })[status] || status
}

/** 打开规则弹窗 */
function openMandateRule() {
  mandateRuleOpen.value = true
  mandateNewKeyword.value = ''
  loadMandateRules()
}

/** 新增关键词规则 */
function handleAddRule() {
  const kw = (mandateNewKeyword.value || '').trim()
  if (!kw) return
  mandateSubmitLoading.value = true
  addMandateRule({ keyword: kw, enabled: '0' }).then(() => {
    proxy.$modal.msgSuccess('已添加关键词「' + kw + '」')
    mandateNewKeyword.value = ''
    loadMandateRules()
  }).finally(() => { mandateSubmitLoading.value = false })
}

/** 启用 / 停用某条规则（enabled='0' 为启用） */
function handleToggleRule(row, val) {
  updateMandateRule({ id: row.id, keyword: row.keyword, enabled: val ? '0' : '1' }).then(() => {
    proxy.$modal.msgSuccess(val ? '已启用' : '已停用')
    loadMandateRules()
  }).catch(() => { loadMandateRules() })
}

/** 删除规则 */
function handleDeleteRule(row) {
  proxy.$modal.confirm('确认删除关键词「' + row.keyword + '」？').then(() => delMandateRule(row.id)).then(() => {
    proxy.$modal.msgSuccess('已删除')
    loadMandateRules()
  }).catch(() => {})
}

/** 一键回填存量：命中规则的项目批量标记 */
function handleApplyRule() {
  proxy.$modal.confirm('将把命中关键词的项目批量标记为指令性任务，确认继续？').then(() => {
    mandateApplyLoading.value = true
    return applyMandateRule()
  }).then(res => {
    proxy.$modal.msgSuccess(res.msg || '已回填')
    loadMandateRules()
    getList()
  }).catch(() => {}).finally(() => { mandateApplyLoading.value = false })
}

/** 自动打标开关 */
function handleAutoMatchChange(val) {
  mandateAutoLoading.value = true
  setMandateAutoMatch(val).then(() => {
    proxy.$modal.msgSuccess(val ? '已开启自动打标' : '已关闭自动打标')
  }).catch(() => { mandateAutoMatch.value = !val }).finally(() => { mandateAutoLoading.value = false })
}

/** 组装「按筛选条件批量操作」所需参数：与列表查询同口径，剔除分页 */
function buildFilterPayload() {
  const p = { ...queryParams.value }
  delete p.pageNum
  delete p.pageSize
  proxy.addDateRange(p, dateRange.value)
  return p
}

/**
 * 批量设置项目性质。
 * 两种模式：
 *   1) 普通跨页勾选 → 下发 ids（集合里可能含其它页的行）
 *   2) 全选模式（选择全部筛选结果）→ 下发 mode='filter' + 当前筛选条件，由后端按同一口径重查 id
 */
function handleSetNature(nature) {
  const isAll = selectAllMode.value
  const count = isAll ? (total.value || 0) : ids.value.length
  if (count <= 0) return
  const scopeText = isAll ? '当前筛选结果全部 ' : '选中的 '
  const isMandate = nature === 'mandate'
  const tip = isMandate
    ? '确认将' + scopeText + count + ' 个项目设为「指令性任务」？\n\n其外部产值将不再计入应收账款与全量外部产值，改道到「指令性任务」独立指标；内部产值照常计算。'
    : '确认取消' + scopeText + count + ' 个项目的「指令性任务」标记？\n\n取消后其外部产值将重新计入应收账款与全量外部产值。'
  const payload = isAll
    ? { mode: 'filter', nature, filter: buildFilterPayload() }
    : { mode: 'ids', nature, ids: ids.value }
  proxy.$modal.confirm(tip).then(() => {
    return setProjectNature(payload)
  }).then(res => {
    proxy.$modal.msgSuccess(res.msg || '操作成功')
    selectAllMode.value = false
    clearSelection()
    getList()
  }).catch(() => {})
}


/** 新增按钮操作 */
function handleAdd() {
  reset()
  loadLeaderList()
  open.value = true
  title.value = "新增项目"
}

/** 修改弹窗关闭（右上角 X / 取消 / 加载失败）：使在途请求失效并复位表单 */
function onFormDialogVisible(v) {
  open.value = v
  if (!v) {
    formSeq++
    formLoading.value = false
    reset()
  }
}

/** 取消按钮 */
function cancel() {
  onFormDialogVisible(false)
}

/** 修改按钮操作（先开窗 + 遮罩，后台取数填充，避免点击后等接口返回才弹窗） */
function handleUpdate(row) {
  reset()
  loadLeaderList()
  const id = row.id || ids.value[0]
  const seq = ++formSeq
  open.value = true
  title.value = "修改项目"
  formLoading.value = true
  getProject(id).then(response => {
    if (seq !== formSeq) return
    form.value = response.data
    if (!form.value.leaderIds) {
      form.value.leaderIds = []
    }
    // 办结时间是 TIMESTAMP：回填成 'yyyy-MM-dd HH:mm:ss' 供日期控件解析
    // （时刻部分不能丢，否则一保存精度就被抹成 00:00:00；历史数据只有日期的补 00:00:00）
    form.value.closeTime = fmtCloseDateTime(form.value.closeTime) || undefined
    originCloseTime = form.value.closeTime || ''
    originFinance = {
      contractId: form.value.contractId,
      assignDate: form.value.assignDate,
      leaderIds: [...(form.value.leaderIds || [])]
    }
    closeTimeDurationHint.value = null
    // 预加载合同选项，确保已选合同能回显名称
    if (form.value.contractId) {
      searchContracts("")
    }
    // 打开弹窗即按"安排日期→今天"实时计算总时长（不依赖用户重新选择日期）
    refreshFormDuration()
    // 先回显关联定线编号（候选未就绪时回退后端 coalesce 显示值）
    syncRelatedCodeInput()
    // 显式加载关联定线候选项目（watch 可能因时序未触发）
    if (form.value.engineeringProject && relatedFieldVisible.value) {
      relatedCandidates.value = []
      getRelatedCandidates(form.value.engineeringProject).then(res => {
        if (seq !== formSeq) return
        relatedCandidates.value = res.data || []
        syncRelatedCodeInput()
      }).catch(() => {
        if (seq === formSeq) relatedCandidates.value = []
      })
    } else {
      relatedCandidates.value = []
    }
  }).catch(() => {
    if (seq !== formSeq) return
    proxy.$modal.msgError("加载项目信息失败，请重试")
    onFormDialogVisible(false)
  }).finally(() => {
    if (seq === formSeq) {
      formLoading.value = false
    }
  })
}

/** 查看详情（跳转项目工作台） */
/** 详情：改为弹窗打开（组件内部可再点「独立页打开」跳原路由页） */
function handleView(row) {
  detailDlgId.value = row.id
  detailDlgVisible.value = true
}

/** 查看作业清单 */
function handleTaskList(row) {
  currentProjectName.value = row.projectName
  taskListOpen.value = true
  taskLoading.value = true
  listTask({ projectId: row.id, pageNum: 1, pageSize: 1000 }).then(response => {
    taskListData.value = response.rows || []
    taskLoading.value = false
  })
}

/** 办结按钮操作（表格遮罩 loading，成功后由 getList 接管） */
function handleComplete(row) {
  proxy.$modal.confirm('确认将项目"' + row.projectName + '"设为已办结吗？办结后不可撤销，该项目将出现在费用结算页面。').then(function() {
    loading.value = true
    return completeProject(row.id)
  }).then(() => {
    getList()
    proxy.$modal.msgSuccess("办结成功")
  }).catch(() => {
    loading.value = false
  })
}

/* ==================== 办结时间（已并入「项目修改」表单） ==================== */

/** 表单里的项目是否已办结 / 已归档：办结时间仅此时显示并可修改 */
const formIsClosed = computed(() =>
  !!form.value.id && (form.value.status === 'closed' || form.value.status === 'archived')
)

/** 打开修改弹窗时记下的原始办结时间，提交时用于判定是否真的改过 */
let originCloseTime = ''
/** 打开修改弹窗时记下的财务口径字段（合同 / 安排日期 / 负责人），保存后据此提示副作用 */
let originFinance = { contractId: undefined, assignDate: undefined, leaderIds: [] }

/** 归一化成 'yyyy-MM-dd HH:mm:ss'：后端可能返回带时区的 ISO 串 */
/** 兼容 ISO-8601（2026-09-28T14:30:00.000+08:00）与 'yyyy-MM-dd HH:mm:ss'；
 *  历史数据若只有日期部分，补 00:00:00（可在弹窗里补填时刻） */
function fmtCloseDateTime(v) {
  if (!v) return ''
  const s = String(v)
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/)
  if (m) {
    return m[1] + '-' + m[2] + '-' + m[3] + ' ' +
      (m[4] || '00') + ':' + (m[5] || '00') + ':' + (m[6] || '00')
  }
  const d = new Date(s.replace(/-/g, '/'))
  if (isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
}

/** 办结日期不能晚于今天（后端同样校验） */
const disableFutureDate = (time) => {
  return !!time && time.getTime() > Date.now()
}

/** 办结时间是否早于安排日期：此时区间反向，后端改为前移安排日期来保住总时长快照 */
const closeTimeBeforeAssign = computed(() => {
  if (!formIsClosed.value) return false
  const v = form.value.closeTime, a = form.value.assignDate
  return !!v && !!a && String(v).slice(0, 10) < String(a).slice(0, 10)
})

/** 改了办结时间就提示总时长会重算成多少（后端按「安排日期→新办结日期」重算冻结快照） */
const closeTimeDurationHint = ref(null)
watch(() => [form.value.closeTime, form.value.assignDate], async ([v, assign]) => {
  if (!formIsClosed.value || !v || !assign || String(v).slice(0, 10) < String(assign).slice(0, 10)) {
    closeTimeDurationHint.value = null
    return
  }
  try {
    const n = await countWorkdays(assign, String(v).slice(0, 10))
    closeTimeDurationHint.value = n + ' 天'
  } catch (e) {
    closeTimeDurationHint.value = null
  }
})

/** 办结时间是否在修改弹窗里被改动过（未办结项目不显示该字段，恒为 false） */
function closeTimeChanged() {
  if (!formIsClosed.value) return false
  const v = form.value.closeTime || ''
  return v !== '' && v !== originCloseTime
}

/** 财务口径字段是否被改动（仅在已办结/已归档项目上提示副作用）：
 *  合同 → 触发外部工作量单价全量重算；安排日期 → 与冻结的总时长快照冲突；负责人 → 移除者的任务被逻辑删除 */
function financeFieldsChanged() {
  if (!formIsClosed.value) return false
  if (!sameId(form.value.contractId, originFinance.contractId)) return true
  if ((form.value.assignDate || '') !== (originFinance.assignDate || '')) return true
  const now = (form.value.leaderIds || []).map(String).sort()
  const old = (originFinance.leaderIds || []).map(String).sort()
  return now.join(',') !== old.join(',')
}

/** 宽松 ID 比较（后端返回的 contractId 可能是 String 也可能是 Number） */
function sameId(a, b) {
  return String(a ?? '') === String(b ?? '')
}

/** 状态变更 */
function handleStatusChange(row) {
   currentRow.value = row
   targetStatus.value = ""
   statusOpen.value = true
}

/** 提交状态变更 */
function submitStatusChange() {
   if (!targetStatus.value) {
      proxy.$modal.msgError("请选择目标状态")
      return
   }
   submitLoading.value = true
   changeProjectStatus(currentRow.value.id, targetStatus.value).then(() => {
      proxy.$modal.msgSuccess("状态变更成功")
      statusOpen.value = false
      getList()
   }).catch(() => {
      // 错误提示由请求拦截器统一处理
   }).finally(() => {
      submitLoading.value = false
   })
}

/** 区域粘贴按钮 */
function handlePaste() {
   pasteText.value = ""
   pasteRows.value = []
   pasteHeaders.value = []
   pasteOpen.value = true
}

/**
 * 按分隔符切分一行粘贴文本，两级：
 *   1) 含 Tab  → 按 Tab 切（Excel 原生复制，最精确）
 *   2) 其它    → 先把「2 个及以上连续空格」压缩成 1 个空格，再按单个空格切
 *
 * 归一化细节：
 *   - 字符类写作 [^\S\t]（= 除 Tab 以外的任意空白，含半角空格 / 全角空格 / 不换行空格），
 *     并且**显式排除 \t**：否则「A\t\tB」（Excel 中 A、B 之间夹一个空单元格）会被压成
 *     「A B」，凭空少一列。
 *   - 旧逻辑是「整行有 2+ 连续空格 → 按 2+ 切，否则按单空格切」，同一批数据里两种口径
 *     混用会导致列数不一致；现统一为「先归一化再按单空格切」。
 *
 * 注意：字段值本身含空格时会被切开，这是该规则的固有取舍；需要精确切分请用 Tab
 * （Excel 直接复制）粘贴。
 */
function splitPasteLine(line) {
   const normalized = line.replace(/[^\S\t]{2,}/g, " ")
   if (normalized.includes("\t")) return normalized.split("\t")
   return normalized.split(/[^\S\t]/)
}

/** 解析粘贴数据 */
function parsePasteData() {
   if (!pasteText.value || !pasteText.value.trim()) {
      proxy.$modal.msgError("请先粘贴数据")
      return
   }
   // 整段 trim()：去掉首尾空白（含行首的缩进空格/Tab），再按行切分。
   // 说明：从 Excel 复制的文本里，「工程编号为空」的行行首会带 Tab，
   // 但那种情况无法与"排版缩进"区分；且这类行本就会因 projectCode 为空被过滤，
   // 不影响最终入库数据。因此统一按"去掉前导空白"处理，结果更可预期。
   const lines = pasteText.value.trim().split(/\r?\n/).filter(l => l.trim() !== "")
   if (lines.length === 0) {
      proxy.$modal.msgError("没有有效数据")
      return
   }
   const rows = lines.map(line => splitPasteLine(line).map(cell => cell.trim()))
   const headerKeywords = ["工程编号", "项目名称", "项目类别", "工程项目", "委托单位", "联系人", "联系电话", "工程地点", "负责人", "备注", "作业部门", "下达日期", "安排日期"]
   const firstRowIsHeader = rows[0].some(cell => headerKeywords.some(kw => cell.includes(kw)))
   const dataRows = firstRowIsHeader ? rows.slice(1) : rows
   pasteRows.value = dataRows
   // 容错：列数取「所有行中的最大列数」，缺列的行尾部视为空，
   // 这样既不会因某行少列而丢列，也不会判问题行（用户要求容错）。
   const numCols = dataRows.reduce((max, r) => Math.max(max, r.length), 0)
   pasteHeaders.value = []
   for (let i = 0; i < numCols; i++) {
      pasteHeaders.value.push({
         field: PASTE_DEFAULT_MAP[i] !== undefined ? PASTE_DEFAULT_MAP[i] : "",
         label: "第" + (i + 1) + "列"
      })
   }
}

/**
 * 归一化粘贴来的日期文本，兼容 Excel 常见的几种写法：
 *   2026-09-10 / 2026/9/10 / 2026.9.10 / 2026年9月10日 → 2026-09-10
 * 无法识别的原样返回，交由后端做最终校验。
 */
function normalizePasteDate(val) {
   if (!val) return val
   const s = String(val).trim()
   const m = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/)
   if (m) {
      const mm = String(m[2]).padStart(2, "0")
      const dd = String(m[3]).padStart(2, "0")
      return `${m[1]}-${mm}-${dd}`
   }
   return s
}

/** 提交粘贴数据 */
function submitPasteData() {
   const projects = pasteRows.value.map(row => {
      const project = {}
      pasteHeaders.value.forEach((header, index) => {
         // field 为空字符串 = 该列被标记为「不导入」，直接跳过
         if (header.field && row[index] !== undefined) {
            let val = String(row[index]).trim()
            if (header.field === "assignDate") val = normalizePasteDate(val)
            // 容错：空值不覆盖后端默认值
            if (val !== "") project[header.field] = val
         }
      })
      return project
   }).filter(p => p.projectCode)
   if (projects.length === 0) {
      proxy.$modal.msgError("没有有效数据（工程编号不能为空）")
      return
   }
   submitLoading.value = true
   batchAddProject(projects).then(response => {
      proxy.$modal.msgSuccess(response.msg)
      pasteOpen.value = false
      pasteText.value = ""
      pasteRows.value = []
      pasteHeaders.value = []
      getList()
      // 只新增 1 条时，直接打开该记录的编辑弹窗，方便用户接着补充信息
      // （批量新增的记录无法一次性编辑，故多条时不做自动弹窗）
      const ids = response.data && response.data.ids
      if (ids && ids.length === 1) {
         handleUpdate({ id: ids[0] })
      }
   }).catch(() => {
      // 错误提示由请求拦截器统一处理
   }).finally(() => {
      submitLoading.value = false
   })
}

/** 提交按钮 */
function submitForm() {
  proxy.$refs["projectRef"].validate(async valid => {
    if (!valid) return
    // 总时长由后端自动计算：进行中项目提交时不携带，后端按"安排日期→今天"重算；
    // 办结/归档项目保留固定值（后端跳过重算）
    const st = form.value.status
    if (st !== 'closed' && st !== 'archived') {
      form.value.totalDuration = null
    }
    submitLoading.value = true
    try {
      // 手动输入的新负责人（字符串姓名）→ 调后端建档换取 userId
      await resolveNewLeaders()
      const savedId = form.value.id
      // 办结时间是否改动要在建档之后判定：leaderIds 此时已归一化为 userId
      const financeChanged = financeFieldsChanged()
      const newCloseTime = closeTimeChanged() ? form.value.closeTime : ''
      let closeTimeSavedFailed = false
      // 精确到秒：办结时刻不能设在未来（日期控件只限制到天）
      if (newCloseTime && new Date(newCloseTime.replace(/-/g, '/')).getTime() > Date.now()) {
        proxy.$modal.msgError("办结时间不能晚于当前时间")
        submitLoading.value = false
        return
      }
      if (savedId != undefined) {
        // ⚠️ updateProject 的 SQL 里没有 close_time 列：普通字段照常保存，
        //    办结时间单独走 updateProjectCloseTime（复用它的状态校验 + 总时长快照重算）
        await updateProject({ ...form.value, closeTime: undefined })
        if (newCloseTime) {
          // 办结时间单独提交失败（如非办结状态）时，其余字段已落库，明确告知用户
          try {
            await updateProjectCloseTime(savedId, newCloseTime)
            originCloseTime = newCloseTime
          } catch (e2) {
            closeTimeSavedFailed = true
          }
        }
        open.value = false
        loadLeaderList()
        refreshListStayOnRow(savedId)
        if (closeTimeSavedFailed) {
          // 失败原因已由请求拦截器提示，这里只交代其余字段的结果
          proxy.$modal.msgWarning("项目信息已保存，但办结时间未修改成功（原因见上方提示）")
        } else if (newCloseTime || financeChanged) {
          let msg = newCloseTime ? "修改成功，办结时间已更新" : "修改成功"
          if (financeChanged) {
            msg += "；该项目已办结，费用结算与月报数值可能随之变化"
          }
          proxy.$modal.msgWarning(msg)
        } else {
          proxy.$modal.msgSuccess("修改成功")
        }
      } else {
        await addProject(form.value)
        proxy.$modal.msgSuccess("新增成功")
        open.value = false
        loadLeaderList()
        refreshListStayOnRow(undefined)
      }
    } catch (e) {
      // 建档失败等错误已由 resolveNewLeaders / 请求拦截器提示，这里仅防止未捕获异常中断流程
    } finally {
      submitLoading.value = false
    }
  })
}

/** 把 leaderIds 中手动输入的姓名项（allow-create 产生的字符串）建档换为 userId，并去重 */
async function resolveNewLeaders() {
  const raw = form.value.leaderIds || []
  const newNames = [...new Set(raw.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()))]
  if (newNames.length === 0) {
    // 仍做一次数字去重（防御）
    form.value.leaderIds = [...new Set(raw)]
    return
  }
  // 姓名若与已有选项同名则直接复用其 userId，避免重复建档
  const nameToId = new Map()
  newNames.forEach(name => {
    const hit = leaderOptions.value.find(u => u.nickName === name)
    if (hit) nameToId.set(name, hit.userId)
  })
  const unresolved = newNames.filter(n => !nameToId.has(n))
  if (unresolved.length > 0) {
    try {
      const results = await Promise.all(unresolved.map(n => ensureLeader(n)))
      unresolved.forEach((n, i) => nameToId.set(n, results[i].userId))
    } catch (e) {
      proxy.$modal.msgError("负责人建档失败：" + (e.msg || e.message || "未知错误"))
      throw e
    }
  }
  form.value.leaderIds = [...new Set(raw.map(v => typeof v === 'string' ? nameToId.get(v.trim()) : v).filter(v => v != null))]
}

/** 保存后刷新列表并定位到刚保存的项目所在页：
 *  记录仍在当前筛选结果中 → 跳到它所在页；已被移出（改动了筛选字段）→ 回到第 1 页 */
function refreshListStayOnRow(id) {
  const pageSize = queryParams.value.pageSize || 10
  // 复用列表遮罩：置 true，后续交给 getList 接管复位（避免提前关掉遮罩）
  loading.value = true
  listProject({ ...queryParams.value, pageNum: 1, pageSize: 10000 }).then(response => {
    const rows = response.rows || []
    const idx = id != undefined ? rows.findIndex(r => r.id === id) : -1
    queryParams.value.pageNum = idx >= 0 ? Math.floor(idx / pageSize) + 1 : 1
    getList()
  }).catch(() => {
    queryParams.value.pageNum = 1
    getList()
  })
}

/** 删除按钮操作 */
function handleDelete(row) {
  const idsToDelete = row.id ? [row.id] : ids.value
  const name = row.id ? row.projectName : ("所选的 " + idsToDelete.length + " 个项目")
  proxy.$modal.confirm('是否确认删除"' + name + '"?').then(function() {
    // 全屏遮罩锁页，防止删除过程中重复点击/操作
    proxy.$modal.loading("正在删除，请稍候...")
    delProject(idsToDelete.join(",")).then(() => {
      proxy.$modal.closeLoading()
      // 批量删除后清空跨页勾选：集合里的行已不存在，保留会导致下一次误删
      if (!row.id) clearSelection()
      getList()
      proxy.$modal.msgSuccess("删除成功")
    }).catch(() => {
      proxy.$modal.closeLoading()
    })
  }).catch(() => {})
}

// ==================== 导出（可选范围 + 可选字段） ====================
/** 后端单次导出行数上限（与 ProjProjectServiceImpl.EXPORT_MAX_ROWS 保持一致） */
const EXPORT_MAX_ROWS = 50000
const exportOpen = ref(false)
const exportLoading = ref(false)
/** 导出范围：filter=全部筛选结果 / selected=仅已勾选的行 */
const exportScope = ref('filter')
/** 已选字段 key（有序，决定导出列顺序） */
const exportFields = ref([])
const exportDragIdx = ref(-1)
const exportOverIdx = ref(-1)

/** 可选字段清单：与费用结算页共用同一份字段池（GET /project/export/fields），接口不可用时用兜底清单 */
const exportPool = ref([])
const exportFieldLoading = ref(false)
const exportColumnList = computed(() =>
  exportPool.value.length ? exportPool.value : fallbackExportFields('project'))

/** 按分组渲染左栏（项目信息 / 合同 / 工作量与产值） */
const exportFieldGroups = computed(() => {
  const groups = []
  const idx = {}
  exportColumnList.value.forEach(c => {
    const g = c.group || 'project'
    if (idx[g] === undefined) {
      idx[g] = groups.length
      groups.push({ group: g, label: exportGroupLabel(g), fields: [] })
    }
    groups[idx[g]].fields.push(c)
  })
  return groups
})

/** 表格列 key → 导出字段池 key（页面列「项目类别」= engineeringProject，导出池统一用 categoryName） */
const PAGE_COLUMN_ALIAS = { engineeringProject: 'categoryName', leaderNames: 'userName' }

/** 默认勾选 = 当前表格可见列（对齐用户在页面上的所见），不在字段池里的键自动忽略 */
function defaultExportFields() {
  const poolKeys = new Set(exportColumnList.value.map(c => c.key))
  const visible = Object.values(columns.value || {})
    .filter(c => c.visible)
    .map(c => PAGE_COLUMN_ALIAS[c.key] || c.key)
    .filter(k => poolKeys.has(k))
  // 导出按负责人拆行（需求 2026-12-03）：负责人与工作量/产值是导出主体列，
  // 页面表格默认不显示这些列时也要强制补进默认勾选
  ;['userName', 'internalWorkload', 'internalOutput', 'externalWorkload', 'externalOutput']
    .forEach(k => { if (poolKeys.has(k)) visible.push(k) })
  const uniq = Array.from(new Set(visible))
  // 按字段池顺序输出，导出列顺序与弹窗展示一致
  return uniq.length
    ? exportColumnList.value.filter(c => uniq.includes(c.key)).map(c => c.key)
    : exportColumnList.value.filter(c => c.defaultVisible).map(c => c.key)
}

/** 加载字段池（接口已剥一层响应体 ⇒ 见铁律 #8 的解包写法） */
function loadExportFields() {
  exportFieldLoading.value = true
  return getExportFields('project').then(res => {
    const list = Array.isArray(res) ? res : (res && res.data) || []
    exportPool.value = Array.isArray(list) ? list : []
  }).catch(() => { exportPool.value = [] }).finally(() => { exportFieldLoading.value = false })
}

const exportFieldSet = computed(() => {
  const s = {}
  exportFields.value.forEach(k => { s[k] = true })
  return s
})
const exportAllChecked = computed(() => {
  return exportColumnList.value.length > 0 && exportFields.value.length === exportColumnList.value.length
})
const exportSomeChecked = computed(() => exportFields.value.length > 0 && !exportAllChecked.value)

function exportLabelOf(key) {
  const c = exportColumnList.value.find(x => x.key === key)
  return c ? c.label : key
}

/** 打开导出弹窗：默认字段 = 当前表格可见列，与界面所见保持一致 */
function openExportDialog() {
  // 已勾选记录时默认导出勾选的（跨页勾选同样计数），否则导出全部筛选结果
  exportScope.value = ids.value.length ? 'selected' : 'filter'
  exportDragIdx.value = -1
  exportOverIdx.value = -1
  exportOpen.value = true
  if (exportPool.value.length) {
    exportFields.value = defaultExportFields()
  } else {
    // 首次打开先取字段池，再按页面可见列定默认（避免闪一下全字段/空清单）
    loadExportFields().then(() => { exportFields.value = defaultExportFields() })
  }
}

/** 左栏勾选/取消：新增的字段追加到末尾，顺序在右栏调整 */
function toggleExportField(col) {
  const i = exportFields.value.indexOf(col.key)
  if (i >= 0) exportFields.value.splice(i, 1)
  else exportFields.value.push(col.key)
}
function toggleExportAll(val) {
  exportFields.value = val ? exportColumnList.value.map(c => c.key) : []
}
function removeExportField(key) {
  const i = exportFields.value.indexOf(key)
  if (i >= 0) exportFields.value.splice(i, 1)
}
function moveExportField(idx, delta) {
  const to = idx + delta
  if (to < 0 || to >= exportFields.value.length) return
  const arr = exportFields.value.slice()
  const [item] = arr.splice(idx, 1)
  arr.splice(to, 0, item)
  exportFields.value = arr
}
function exportDragStart(idx) { exportDragIdx.value = idx }
function exportDrop(idx) {
  const from = exportDragIdx.value
  exportDragIdx.value = -1
  exportOverIdx.value = -1
  if (from < 0 || from === idx) return
  const arr = exportFields.value.slice()
  const [item] = arr.splice(from, 1)
  arr.splice(idx, 0, item)
  exportFields.value = arr
}
function resetExportFields() {
  exportFields.value = defaultExportFields()
}

/** 提交导出：剔除分页参数；与列表共用同一套筛选条件（含 addDateRange 下推） */
function submitExport() {
  if (!exportFields.value.length) {
    proxy.$modal.msgWarning('请至少选择一个导出字段')
    return
  }
  const params = { ...queryParams.value }
  delete params.pageNum
  delete params.pageSize
  // 项目类别多选：数组 → 逗号串（导出走 tansParams 表单编码，与查询同口径）
  params.projectCategoryIds = Array.isArray(params.projectCategoryIds) && params.projectCategoryIds.length
    ? params.projectCategoryIds.join(',')
    : undefined
  proxy.addDateRange(params, dateRange.value)
  params.fields = exportFields.value.join(',')
  params.scope = exportScope.value
  if (exportScope.value === 'selected') params.ids = ids.value.join(',')
  exportLoading.value = true
  exportProject(params).then(res => {
    const blob = res.data
    if (blob && blob.type && blob.type.includes('application/json')) {
      return blob.text().then(t => {
        try {
          const o = JSON.parse(t)
          proxy.$modal.msgError(o.msg || '导出失败')
        } catch (e) { proxy.$modal.msgError('导出失败') }
      })
    }
    saveAs(new Blob([blob]), parseExportFileName(res, '项目列表_' + exportFileStamp() + '.xlsx'))
    exportOpen.value = false
  }).catch(() => {}).finally(() => { exportLoading.value = false })
}

/** 导出文件名时间戳：yyyyMMddHHmmss（与后端命名格式一致） */
function exportFileStamp() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds())
}

/** 优先用后端 Content-Disposition 里的文件名，解析失败回退 */
function parseExportFileName(res, fallback) {
  const cd = (res && res.headers && (res.headers['content-disposition'] || res.headers['Content-Disposition'])) || ''
  const m = cd.match(/filename\*=UTF-8''([^;]+)/i)
  if (m) {
    try { return decodeURIComponent(m[1].replace(/\+/g, '%20')) } catch (e) { /* ignore */ }
  }
  const m2 = cd.match(/filename="?([^";]+)"?/i)
  return m2 ? m2[1] : fallback
}

// ===== 路由入参 =====
// ⚠️ 首页统计下钻已全部改为弹窗明细，本页不再接收任何下钻筛选条件
//    （原 leaderId / categoryIds / categoryIncludeNull / clientUnit / overdue / 项目性质 / 来源 /
//     三个日期窗 等带条件跳转已下线）——否则用户看不到这些隐藏条件，在高级筛选里再加条件查询时
//     结果是「隐藏条件 ∧ 新条件」的叠加，与预期不符。
// 仅保留两类定位参数：
//   1) ?id=xxx           —— 首页 TOP10 / 风险清单点进来，渲染后打开该项目的修改弹窗
//   2) ?projectCode=xxx  —— 通知中心落地（见下方 useNotifyLanding）
const route = useRoute()
const drillQuery = route.query || {}
// 通知中心跳转定位：?projectCode=xxx&from=notify → 先设好落地参数（紧随其后的唯一一次 getList 查询）
const notify = useNotifyLanding({
  apply: (q) => {
    if (!q.projectCode) return false
    queryParams.value.projectCode = String(q.projectCode)
    queryParams.value.pageNum = 1
    searchMemory.setProjectCode(queryParams.value.projectCode)
    return true
  },
  clearKeys: ['projectCode'],
  onReenter: () => handleQuery()
})

const pinnedProjectCode = notify.pinnedProjectCode
const notifyLanded = notify.applyNotifyLanding()
getList()
// 全局工程编号回填：仅回填输入框，不自动查询（用户点「查询」才生效）
if (!notifyLanded && searchMemory.projectCode && !queryParams.value.projectCode) {
  queryParams.value.projectCode = searchMemory.projectCode
}
loadColumns()
loadSavedSchemes()
loadCategoryTree()
loadLeaderList()
loadDistinctValues()
// 从首页 TOP10 / 风险清单点进来（query.id）：列表渲染后打开该项目的修改弹窗
if (drillQuery.id) {
  nextTick(() => handleUpdate({ id: Number(drillQuery.id) }))
}
</script>

<style scoped>
/* ---- 办结时间字段下的说明 / 重算提示 ---- */
.close-time-tip {
   margin-top: 4px;
   font-size: 12px;
   line-height: 1.5;
   color: #909399;
}
/* 办结时间早于安排日期：不是报错，但要让用户知道安排日期会被改 */
.close-time-warn {
   color: #e6a23c;
}
/* ---- 项目详情弹窗：高度固定为视口的 88%（不随 tab / 内容多少伸缩），超高的内容在 body 内滚动 ----
   注意：el-dialog 是 inheritAttrs:false，class 落在 .el-dialog 根节点自身，
   所以这里不能用 :deep(.el-dialog)（那会编译成后代选择器，匹配不到）。 */
.project-detail-dialog {
   display: flex;
   flex-direction: column;
   height: 88vh;
   max-height: 88vh;
   margin-bottom: 0;
}
.project-detail-dialog :deep(.el-dialog__header) {
   padding-top: 10px;
   padding-bottom: 0;
   margin-right: 0;
}
.project-detail-dialog :deep(.el-dialog__body) {
   flex: 1;
   min-height: 0;
   padding: 10px 14px 14px;
   overflow: auto;
}
/* ---- 导出弹窗 ---- */
.export-tip {
   font-size: 12px;
   color: #909399;
   line-height: 1.6;
   margin-bottom: 10px;
}
.export-panes {
   display: flex;
   gap: 12px;
}
.export-pane {
   flex: 1;
   border: 1px solid #ebeef5;
   border-radius: 6px;
   overflow: hidden;
}
.export-pane-head {
   padding: 6px 10px;
   background: #f5f7fa;
   border-bottom: 1px solid #ebeef5;
   font-size: 13px;
   color: #303133;
   display: flex;
   align-items: center;
   justify-content: space-between;
}
.export-pane-body {
   height: 320px;
   overflow-y: auto;
   padding: 4px 0;
}
.export-field {
   display: flex;
   align-items: center;
   gap: 2px;
   padding: 2px 10px;
   cursor: pointer;
}
.export-field:hover { background: #f5f7fa; }
/* 字段分组标题（项目信息 / 合同 / 工作量与产值 / 结算付款） */
.export-group-title {
   padding: 6px 10px 2px;
   font-size: 12px;
   color: #909399;
   font-weight: 600;
}
.export-field-label { font-size: 13px; color: #606266; }
.export-field-tag {
   font-size: 11px;
   color: #909399;
   border: 1px solid #dcdfe6;
   border-radius: 8px;
   padding: 0 5px;
   margin-left: 4px;
}
.export-sel {
   display: flex;
   align-items: center;
   gap: 4px;
   padding: 3px 8px;
   border: 1px dashed transparent;
}
.export-sel.is-dragging { opacity: 0.4; }
.export-sel.is-over { border-top: 2px solid #409eff; }
.export-sel-idx {
   width: 18px;
   text-align: right;
   font-size: 12px;
   color: #c0c4cc;
}
.export-sel-label {
   flex: 1;
   font-size: 13px;
   color: #303133;
   overflow: hidden;
   text-overflow: ellipsis;
   white-space: nowrap;
}
.export-sel-ops { display: flex; align-items: center; flex-shrink: 0; }
.export-empty {
   padding: 20px;
   text-align: center;
   font-size: 13px;
   color: #c0c4cc;
}
/* ---- 跨页勾选提示条 ---- */
.cross-select-bar {
   display: flex;
   align-items: center;
   gap: 10px;
   margin-bottom: 8px;
   padding: 5px 12px;
   border: 1px solid #b3d8ff;
   background: #ecf5ff;
   border-radius: 4px;
   font-size: 13px;
   color: #409eff;
}
.cross-select-bar.is-all {
   border-color: #f5dab1;
   background: #fdf6ec;
   color: #e6a23c;
}
.cross-select-bar b { font-size: 14px; margin: 0 2px; }
.drag-handle {
   cursor: move;
   color: #c0c4cc;
   letter-spacing: -2px;
   user-select: none;
}
/* 搜索工具栏 */
.search-toolbar {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}
.global-search {
  flex: 1;
}
.global-search :deep(.el-input__wrapper) {
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}

/* 状态胶囊导航 */
.status-capsules {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 0 12px 0;
  border-bottom: 1px solid #ebeef5;
  margin-bottom: 0;
}
.status-label {
  font-size: 13px;
  color: #606266;
  margin-right: 4px;
}
/* 负责人下拉中的离职用户选项：灰色弱化显示 */
.leader-dimissed {
  color: #909399;
}
/* 合同下拉项：编号+名称｜委托单位 —— 灰字展示，让"按委托单位搜索"命中的原因可见 */
.contract-option-unit {
  color: #909399;
  font-size: 12px;
}
.status-capsule {
  display: inline-flex;
  align-items: center;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 13px;
  background: #f5f7fa;
  color: #606266;
  cursor: pointer;
  transition: all 0.2s ease;
  user-select: none;
  border: 1px solid transparent;
}
.status-capsule:hover {
  background: #ecf5ff;
  color: #409eff;
}
.status-capsule.active {
  background: #ecf5ff;
  color: #409eff;
  border-color: #409eff;
  font-weight: 600;
}

/* 高级筛选折叠触发器 */
.advanced-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 0;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
  user-select: none;
  border-bottom: 1px solid #ebeef5;
}
.advanced-toggle:hover {
  color: #409eff;
}
.toggle-arrow {
  font-size: 12px;
  transition: transform 0.2s ease;
  color: #909399;
}
.toggle-arrow.is-open {
  transform: rotate(180deg);
}
.toggle-label {
  font-weight: 500;
  color: #303133;
}
.toggle-hint {
  color: #909399;
  font-size: 12px;
}

/* 高级筛选面板 */
.advanced-filter-panel {
  border-radius: 8px;
  padding: 16px 20px;
  margin: 10px 0;
}
.filter-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px 24px;
}
.filter-item-label {
  font-size: 13px;
  margin-bottom: 6px;
}


/* 快捷日期 */
.quick-date-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 14px;
}
.quick-date-label {
  font-size: 13px;
}
.quick-date-row .el-button {
  padding: 4px 12px;
  font-size: 12px;
  background: transparent;
}
.quick-date-row .el-button:hover {
  border-color: #409eff;
  color: #409eff;
}

/* 分割线 */
.filter-divider {
  height: 1px;
  background: #ebeef5;
  margin: 14px 0;
}

/* 筛选方案 */
.scheme-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  position: relative;
}
.scheme-label {
  font-size: 13px;
  color: #c0c4cc;
}
.scheme-tag {
  display: inline-flex;
  align-items: center;
  padding: 3px 12px;
  border-radius: 4px;
  font-size: 12px;
  background: #3a3a3a;
  color: #c0c4cc;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid transparent;
}
.scheme-tag:hover {
  background: #4a4a4a;
}
.scheme-tag.active {
  background: #409eff;
  color: #fff;
  border-color: #409eff;
}
.collapse-link {
  margin-left: auto;
  font-size: 12px;
  color: #909399;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 4px;
}
.collapse-link:hover {
  color: #409eff;
}
.collapse-arrow {
  font-size: 12px;
}

/* 操作栏紧凑化（保留兼容） */
.compact-ops {
  margin-top: 5px !important;
  /* 与下方表格/跨页提示条留出间距：RuoYi 的 mb8(8px) 太窄，这里统一用 12px 覆盖 */
  margin-bottom: 5px !important;
}

/* ===== OA 项目同步弹窗（沿用系统 #f5f7fa / #ebeef5 浅灰面板与 8px 间距节奏） ===== */
.oa-sync-dialog :deep(.el-dialog__header) {
  padding-bottom: 10px;
  margin-right: 0;
}
.oa-sync-dialog :deep(.el-dialog__body) {
  padding: 0 18px 14px;
}
.oa-sync-dialog :deep(.el-dialog__footer) {
  padding-top: 10px;
  border-top: 1px solid #ebeef5;
}
.oa-sync-header {
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #f5f7fa;
  overflow: hidden;
}
.oa-sync-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
}
.oa-sync-header-main {
  min-width: 0;
}
.oa-sync-header-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.oa-sync-header-desc {
  margin-top: 5px;
  font-size: 12px;
  color: #606266;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.oa-sync-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.oa-sync-running {
  font-size: 12px;
  color: #409eff;
}
.oa-sync-header-bottom {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px dashed #e4e7ed;
  background: #fafbfc;
}
.oa-sync-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.oa-sync-bar-label {
  font-size: 12px;
  font-weight: 500;
  color: #606266;
  white-space: nowrap;
}
.oa-sync-bar-strong {
  font-size: 12px;
  font-weight: 600;
  color: #303133;
}
.oa-sync-bar-hint {
  font-size: 12px;
  color: #909399;
}
.oa-sync-bar-spacer {
  flex: 1 1 auto;
}
/* EP 日期选择器根节点自带 flex-grow:1，作为 flex 子项需 :deep 固定宽度 */
.oa-sync-header-bottom :deep(.oa-range-picker),
.oa-sync-bar :deep(.oa-range-picker) {
  flex: 0 0 240px;
  width: 240px;
}
.oa-sync-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-top: 10px;
}
.oa-metric {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #f5f7fa;
}
.oa-metric-label {
  font-size: 12px;
  color: #909399;
}
.oa-metric-value {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  font-variant-numeric: tabular-nums;
}
.oa-metric-value.is-success {
  color: #67c23a;
}
.oa-metric-value.is-danger {
  color: #f56c6c;
}
.oa-sync-warning {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
  padding: 9px 12px;
  background: #fdf6ec;
  border: 1px solid #f5dab1;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: #7a5a1e;
}
.oa-sync-warning-main {
  flex: 1;
  min-width: 0;
}
.oa-sync-warning-title {
  font-weight: 600;
  color: #b8791a;
}
.oa-sync-tabs {
  margin-top: 12px;
}
.oa-sync-tabs :deep(.el-tabs__header) {
  margin-bottom: 10px;
}
.oa-sync-tabs :deep(.el-tabs__item) {
  font-size: 13px;
}
.oa-sync-table :deep(.el-table__header-wrapper th.el-table__cell) {
  background: #f5f7fa;
  color: #606266;
  font-weight: 600;
}
.oa-mapping-form {
  padding: 10px 12px 0;
  margin-bottom: 10px;
  background: #f5f7fa;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.oa-mapping-form :deep(.el-form-item) {
  margin-bottom: 10px;
}
.oa-mapping-badge {
  margin-left: 4px;
  vertical-align: middle;
}
.oa-unmapped-list {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed #e4e7ed;
}
.oa-unmapped-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.oa-unmapped-tag {
  cursor: pointer;
}

/* 列表总时长"计算中..." */
.duration-loading {
  color: #a8abb2;
  font-size: 12px;
}

/* ===== 指令性任务规则弹窗 ===== */
.mandate-tip {
  background: #fdf6ec;
  border: 1px solid #f5dab1;
  border-radius: 6px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.7;
  color: #7a5a1e;
  margin-bottom: 12px;
}
.mandate-tip b { color: #b8791a; }
.mandate-switch-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0 12px;
}
.mandate-switch-label { font-size: 13px; font-weight: 600; color: #303133; }
.mandate-switch-hint { font-size: 12px; color: #909399; }
.mandate-add-row {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.mandate-preview-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px dashed #e4e7ed;
  font-size: 13px;
  color: #606266;
}
.mandate-num { color: #e6a23c; font-size: 15px; }

/* ===== 在办超期行高亮（方案A：左色条 + 浅底纹 + 行尾徽标） =====
   注意：表格为 stripe 斑马纹，行底色必须 !important 才能覆盖 .el-table__row--striped 与 hover 底色；
   左色条用 inset box-shadow 画在首列单元格上，避免额外占位导致列错位。 */
:deep(.el-table .row-overdue > td.el-table__cell) {
  background: #fcebeb !important;
}
:deep(.el-table .row-overdue:hover > td.el-table__cell) {
  background: #f9dede !important;
}
:deep(.el-table .row-overdue > td.el-table__cell:first-child) {
  box-shadow: inset 3px 0 0 0 #e24b4a;
}
:deep(.el-table .row-overdue td.el-table__cell) {
  color: #a32d2d;
}
.overdue-badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 9px;
  background: #f7c1c1;
  color: #501313;
  font-size: 12px;
  white-space: nowrap;
}
</style>
