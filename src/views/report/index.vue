<template>
  <div class="app-container report-workbench">
    <!-- ═══════════ ① 顶部工具栏 ═══════════ -->
    <el-card shadow="never" class="toolbar-card">
      <div class="toolbar-row">
        <div class="toolbar-group">
          <span class="t-label">报表模板</span>
          <el-select v-model="currentTemplateId" filterable placeholder="请选择模板" style="width: 280px" :loading="optionsLoading" @change="onTemplateChange">
            <el-option-group label="内置模板（样式 100% 还原）">
              <el-option v-for="t in builtinTemplates" :key="t.id" :label="t.templateName" :value="t.id" />
            </el-option-group>
            <el-option-group label="自定义模板（继承样式·动态列）">
              <el-option v-for="t in customTemplates" :key="t.id" :label="t.templateName" :value="t.id" />
            </el-option-group>
          </el-select>
          <el-button type="primary" link icon="Setting" v-hasPermi="['report:report:template']" @click="openDesigner">设计字段</el-button>
          <el-button type="danger" link icon="Delete" v-if="isCustomTemplate" v-hasPermi="['report:report:template']" @click="handleDeleteTemplate">删除模板</el-button>
        </div>

        <div class="toolbar-group">
          <span class="t-label">筛选方案</span>
          <el-select v-model="currentFilterId" clearable filterable placeholder="无筛选方案" style="width: 220px" :loading="optionsLoading" @change="onFilterChange">
            <el-option-group :label="'模板默认方案（' + (currentTemplate?.templateName || '当前模板') + '）'">
              <el-option :value="DEFAULT_FILTER_ID" :label="templateDefaultFilterLabel" />
            </el-option-group>
            <el-option-group label="我的方案（全局共享）">
              <el-option v-for="f in filterSchemes" :key="f.id" :label="f.filterName" :value="f.id" />
            </el-option-group>
          </el-select>
          <el-button type="primary" link icon="Operation" v-hasPermi="['report:report:filter']" @click="openFilterDialog">筛选设置</el-button>
          <el-button type="warning" link icon="FolderAdd" :disabled="!selectedFilterKeys.length" :loading="filterSaving" v-hasPermi="['report:report:filter']" @click="saveFilterScheme">{{ isDefaultFilterMode ? '保存为模板默认' : '保存筛选' }}</el-button>
          <el-button type="success" link icon="DocumentCopy" :disabled="!selectedFilterKeys.length" :loading="filterSaving" v-hasPermi="['report:report:filter']" @click="saveAsNewFilterScheme">另存为</el-button>
          <el-button type="warning" link icon="EditPen" :disabled="!canRenameFilter" v-hasPermi="['report:report:filter']" @click="handleRenameFilter">重命名</el-button>
          <el-button type="danger" link icon="Delete" :disabled="!canDeleteFilter" v-hasPermi="['report:report:filter']" @click="handleDeleteFilter">删除方案</el-button>
        </div>

        <div class="toolbar-right">
          <!-- 「上报记录」复选框：仅「只定未验及补之前扣除项目」报表显示；当月已上报过则置灰 -->
          <el-checkbox
            v-if="isZdywTemplate"
            v-hasPermi="['report:report:log']"
            v-model="submitAsReport"
            :disabled="monthSubmitted"
            class="submit-toggle"
            @change="onSubmitAsReportChange"
          >
            上报记录
            <span v-if="monthSubmitted" class="submit-toggle-tip">本月已上报，下月可再上报</span>
          </el-checkbox>
          <el-button type="primary" icon="Download" size="small" :loading="exporting" v-hasPermi="['report:report:export']" @click="openExportDialog">导出报表</el-button>
          <el-button icon="Clock" size="small" v-hasPermi="['report:report:log']" @click="openLogDialog">导出历史</el-button>
          <el-button icon="Promotion" size="small" v-hasPermi="['report:report:log']" @click="openSubmitDialog">上报历史</el-button>
        </div>
      </div>

      <!-- ② 筛选条件区：只渲染「筛选设置」中勾选的筛选器 -->
      <div v-if="selectedFilterKeys.length" class="filter-area">
        <div class="filter-head">
          <span class="filter-title">当前筛选条件（{{ selectedFilterKeys.length }} 项）</span>
          <span class="filter-scheme" v-if="currentFilterSchemeName">方案：{{ currentFilterSchemeName }}</span>
          <el-button link type="primary" @click="openFilterDialog">⚙ 调整筛选</el-button>
          <el-button link v-if="hasAnyFilterValue" @click="clearFilterValues">清空值</el-button>
        </div>
        <div class="filter-grid">
          <div v-for="fk in selectedFilterKeys" :key="fk" class="filter-item">
            <span class="filter-label" :title="fieldPoolMeta(fk)?.label">
              {{ fieldPoolMeta(fk)?.label || fk }}
              <em v-if="orFilterKeys.includes(fk)" class="or-tag" title="该条件与其它标「或」的条件取并集">或</em>
            </span>
            <!-- 文本模糊匹配 -->
            <el-input v-if="FILTER_MAP[fk].widget === 'input'" :model-value="fv(FILTER_MAP[fk].mapKey)" placeholder="模糊匹配" clearable size="small" @update:model-value="setFv(FILTER_MAP[fk].mapKey, $event)" @keyup.enter="debouncePreview" @clear="debouncePreview" @change="debouncePreview" />
            <!-- 单选下拉 -->
            <el-select v-else-if="FILTER_MAP[fk].widget === 'select'" :model-value="fv(FILTER_MAP[fk].mapKey)" clearable placeholder="全部" size="small" style="width: 100%" @update:model-value="setFv(FILTER_MAP[fk].mapKey, $event)" @change="debouncePreview">
              <el-option v-for="(label, val) in selectOptions(fk)" :key="val" :label="label" :value="val" />
            </el-select>
            <!-- 多选下拉（项目状态等） -->
            <el-select v-else-if="FILTER_MAP[fk].widget === 'multiSelect'" :model-value="fv(FILTER_MAP[fk].mapKey)" multiple collapse-tags clearable placeholder="全部" size="small" style="width: 100%" @update:model-value="setFv(FILTER_MAP[fk].mapKey, $event)" @change="debouncePreview">
              <el-option v-for="(label, val) in selectOptions(fk)" :key="val" :label="label" :value="val" />
            </el-select>
            <!-- 日期区间（meta.month = true 时渲染为年月区间 monthrange，值格式 YYYY-MM） -->
            <el-date-picker
              v-else-if="FILTER_MAP[fk].widget === 'daterange'"
              :model-value="dateRangeValue(fk)"
              :type="FILTER_MAP[fk].month ? 'monthrange' : 'daterange'"
              range-separator="~"
              :start-placeholder="FILTER_MAP[fk].month ? '开始年月' : '开始日期'"
              :end-placeholder="FILTER_MAP[fk].month ? '结束年月' : '结束日期'"
              :value-format="FILTER_MAP[fk].month ? 'YYYY-MM' : 'YYYY-MM-DD'"
              size="small" style="width: 100%"
              @update:model-value="onDateRangeChange(fk, $event)"
            />
            <!-- 数值区间 -->
            <div v-else-if="FILTER_MAP[fk].widget === 'numberRange'" class="range-pair">
              <el-input-number :model-value="fv(FILTER_MAP[fk].range[0])" :controls="false" placeholder="最小值" size="small" style="width: 100%" @update:model-value="setFv(FILTER_MAP[fk].range[0], $event)" @change="debouncePreview" />
              <span class="range-sep">~</span>
              <el-input-number :model-value="fv(FILTER_MAP[fk].range[1])" :controls="false" placeholder="最大值" size="small" style="width: 100%" @update:model-value="setFv(FILTER_MAP[fk].range[1], $event)" @change="debouncePreview" />
            </div>
            <!-- 单值数值 -->
            <el-input-number v-else :model-value="fv(FILTER_MAP[fk].mapKey)" :controls="false" :placeholder="FILTER_MAP[fk].placeholder || '数值'" size="small" style="width: 100%" @update:model-value="setFv(FILTER_MAP[fk].mapKey, $event)" @change="debouncePreview" />
          </div>
        </div>
      </div>
      <div v-else class="filter-empty">
        <el-icon><Filter /></el-icon>
        <span>未启用筛选条件 — 点击「筛选设置」勾选需要的筛选项（可调整顺序、保存为方案复用）</span>
      </div>
    </el-card>

    <!-- ═══════════ ③ 导出预览 ═══════════ -->
    <el-card shadow="never" class="preview-card">
      <div class="preview-head">
        <div class="preview-info">
          <span class="preview-title">导出预览</span>
          <template v-if="currentTemplate">
            <el-tag size="small" :type="isCustomTemplate ? 'warning' : 'success'" effect="plain">
              {{ isCustomTemplate ? '自定义模板' : '内置模板' }}
            </el-tag>
            <el-tag size="small" type="info" effect="plain">{{ currentTemplate.hasSummaryRow === 'Y' ? '含合计行' : '不含合计行' }}</el-tag>
            <el-tag size="small" effect="plain">{{ (currentTemplate.fieldList || []).length }} 列</el-tag>
            <el-tag size="small" :type="previewTotal > 0 ? 'primary' : 'info'" effect="plain">命中 {{ previewTotal }} 条</el-tag>
            <span class="preview-limit">（第 {{ previewPage.pageNum }} / {{ previewPageCount }} 页 · 每页 {{ previewPage.pageSize }} 条）</span>
          </template>
          <!-- 按单位合并开关（仅单位合并类内置模板显示）：预览实时联动，导出与预览保持一致 -->
          <div v-if="currentTemplate && isUnitMergeTemplate" class="preview-merge-toggle">
            <el-switch v-model="mergeUnitCells" size="small" @change="onMergeToggle" />
            <span class="merge-label">按单位合并单元格</span>
            <el-tooltip placement="top" content="开启：按单位排序、单位名称列合并、到账时间按单位汇总；关闭：保持原始顺序逐条显示。导出文件与预览保持一致">
              <el-icon class="merge-help"><QuestionFilled /></el-icon>
            </el-tooltip>
          </div>
        </div>
        <el-button v-if="currentTemplate" size="small" :loading="previewLoading" @click="doPreview">
          <el-icon><Refresh /></el-icon>&nbsp;刷新预览
        </el-button>
      </div>

      <!-- 列结构速览（所见即所得：按多级表头分组展示） -->
      <div v-if="headerTree.length" class="col-preview">
        <template v-for="(node, i) in headerTree" :key="'p' + i">
          <div v-if="node.isGroup" class="col-group">
            <span class="group-name">{{ node.label }}</span>
            <div class="group-chips">
              <div v-for="(leaf, j) in node.children" :key="'pc' + j" class="col-chip" :title="leaf.fieldKey">
                <span class="col-order">{{ leaf.colIndex + 1 }}</span>{{ leaf.label }}
              </div>
            </div>
          </div>
          <div v-else class="col-chip" :title="node.fieldKey">
            <span class="col-order">{{ node.colIndex + 1 }}</span>{{ node.label }}
          </div>
        </template>
      </div>

      <el-table
        ref="previewTableRef"
        v-loading="previewLoading"
        :data="previewRows"
        :span-method="previewSpanMethod"
        :row-class-name="previewRowClassName"
        border size="small"
        max-height="460"
        empty-text="暂无数据 — 调整筛选条件或更换模板后导出"
        @selection-change="onSelectionChange"
      >
        <!-- 勾选列：默认全选，去勾选的记录不导出 / 不上报（拆行模板：同一项目仅首行可勾选） -->
        <el-table-column type="selection" width="42" align="center" :selectable="previewSelectable" />
        <!-- 上报状态标记列（仅 zdyw/byx 模板预览展示，不参与导出列） -->
        <!-- 口径与「上报时间」列一致：该模板的上报时间列有值即为「已上报」；悬停可看来源 -->
        <el-table-column v-if="showSubmitStatus" label="上报状态" width="82" align="center">
          <template #default="{ row }">
            <el-tooltip
              v-if="row.__submitSource"
              :content="row.__submitSource === 'history' ? '历史导入补录（未走系统上报流程，上报时间取补录记录）' : '已通过「导出并上报领导」上报'"
              placement="top"
            >
              <el-tag type="success" size="small" effect="plain">已上报</el-tag>
            </el-tooltip>
            <el-tag v-else type="info" size="small" effect="plain">未上报</el-tag>
          </template>
        </el-table-column>
        <template v-for="(node, i) in headerTree" :key="'h' + i">
          <!-- 分组节点：多级表头（外层列 = 分组名） -->
          <el-table-column v-if="node.isGroup" :label="node.label" align="center">
            <el-table-column
              v-for="(leaf, j) in node.children"
              :key="'g' + i + '_' + j"
              :label="leaf.label"
              :prop="'c' + leaf.colIndex"
              :min-width="leafWidth(leaf)"
              :show-overflow-tooltip="!isMultilineField(leaf.fieldKey)"
            >
              <template #default="{ row }">
                <span :class="{ 'cell-number': isNumberFieldKey(leaf.fieldKey), 'cell-preline': isMultilineField(leaf.fieldKey) }">{{ formatCell(row['c' + leaf.colIndex]) }}</span>
              </template>
            </el-table-column>
          </el-table-column>
          <!-- 叶子节点：一级表头 -->
          <el-table-column
            v-else
            :label="node.label"
            :prop="'c' + node.colIndex"
            :min-width="leafWidth(node)"
            :show-overflow-tooltip="!isMultilineField(node.fieldKey)"
          >
            <template #default="{ row }">
              <span :class="{ 'cell-number': isNumberFieldKey(node.fieldKey), 'cell-preline': isMultilineField(node.fieldKey) }">{{ formatCell(row['c' + node.colIndex]) }}</span>
            </template>
          </el-table-column>
        </template>
      </el-table>
      <!-- 预览分页（服务端分页：每次只取一页，避免大数据量时全量加载卡顿） -->
      <pagination
        v-show="previewTotal > 0"
        :total="previewTotal"
        v-model:page="previewPage.pageNum"
        v-model:limit="previewPage.pageSize"
        :page-sizes="[10, 20, 50, 100]"
        @pagination="onPreviewPageChange"
      />
    </el-card>

    <!-- ═══════════ ④ 筛选设置弹窗 ═══════════ -->
    <el-dialog v-model="filterDialogVisible" title="筛选设置" width="80%" append-to-body destroy-on-close>
      <div class="filter-config-body">
        <div class="config-panel left">
          <div class="panel-title">可选筛选字段（勾选即启用）</div>
          <div class="panel-scroll">
            <template v-for="group in filterableGroups" :key="group.name">
              <div class="group-name">{{ group.name }}</div>
              <el-checkbox
                v-for="f in group.fields"
                :key="f.key"
                :model-value="filterDraft.includes(f.key)"
                class="field-checkbox"
                @change="(v) => toggleDraftField(f.key, v)"
              >
                {{ f.label }}
              </el-checkbox>
            </template>
          </div>
        </div>
        <div class="config-panel right">
          <div class="panel-title">已启用（{{ filterDraft.length }}）— 上下调整顺序；勾「或」的条件之间取并集</div>
          <div class="panel-scroll">
            <div v-if="!filterDraft.length" class="panel-empty">未启用任何筛选条件</div>
            <div v-for="(fk, idx) in filterDraft" :key="fk" class="order-row">
              <span class="order-label">{{ fieldPoolMeta(fk)?.label || fk }}</span>
              <!-- 「或」标记：勾选的条件之间取并集，其余条件仍是交集 -->
              <el-checkbox
                :model-value="orFilterKeys.includes(fk)"
                size="small"
                class="or-check"
                title="勾选后该条件与其它勾选了「或」的条件取并集（满足任一即可）"
                @change="(v) => toggleOrKey(fk, v)"
              >或</el-checkbox>
              <el-button-group size="small">
                <el-button :icon="'Top'" :disabled="idx === 0" @click="moveDraft(idx, -1)" />
                <el-button :icon="'Bottom'" :disabled="idx === filterDraft.length - 1" @click="moveDraft(idx, 1)" />
              </el-button-group>
              <el-button size="small" type="danger" :icon="'Close'" circle @click="removeDraft(idx)" />
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button @click="filterDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmFilterDialog">确定</el-button>
      </template>
    </el-dialog>

    <!-- ═══════════ ⑤ 字段设计器弹窗 ═══════════ -->
    <el-dialog 
      v-model="designerVisible" 
      :title="designerIsBuiltin ? '设计自定义模板' : '编辑自定义模板字段'" 
      width="80%" 
      class="report-designer-dialog"
      append-to-body 
      destroy-on-close
      :close-on-click-modal="false"
    >
      <!-- 头部工具条 -->
      <div class="designer-head">
        <div class="designer-name">
          <span class="t-label">模板名称</span>
          <el-input v-model="designerName" placeholder="请输入自定义模板名称" style="width: 300px" maxlength="50" show-word-limit />
        </div>
        <div class="designer-meta">
          <el-tag size="small" effect="plain">{{ designerIsBuiltin ? '基于内置模板' : '自定义模板' }}</el-tag>
          <span class="meta-source">来源：{{ designerSourceName }}</span>
          <el-button size="small" :icon="'RefreshLeft'" @click="resetDesigner">恢复默认</el-button>
          <span class="summary-switch">
            追加合计行
            <el-switch v-model="designerHasSummary" size="small" />
          </span>
        </div>
      </div>

      <!-- 主体：字段库 + 设计区 -->
      <div class="designer-body">
        <!-- 左：字段库 -->
        <div class="designer-pool">
          <div class="pool-search">
            <el-input v-model="designerSearch" placeholder="搜索字段名称…" size="small" clearable :prefix-icon="'Search'" />
          </div>
          <div class="pool-legend">
            <span class="legend-dot src-subject" title="基础字段" />基础
            <span class="legend-dot src-agg" title="汇总字段" />汇总
            <span class="legend-dot src-dynamic" title="动态字段" />动态
          </div>
          <div class="pool-scroll">
            <template v-for="group in filteredDesignerGroups" :key="group.name">
              <div class="pool-group-card">
                <div class="pool-group-head" @click="toggleGroupCollapse(group.name)">
                  <div class="pool-group-left">
                  <el-icon class="pool-group-arrow" :class="{ 'is-open': !designerCollapsed[group.name] }">
                    <Arrow-Right v-if="designerCollapsed[group.name]" />
                    <Arrow-Down v-else />
                  </el-icon>
                    <span class="pool-group-name">{{ group.name }}</span>
                  </div>
                  <div class="pool-group-right">
                    <span class="pool-group-count" :class="{ 'is-full': groupCheckedCount(group.name) === group.fields.length }">
                      {{ groupCheckedCount(group.name) }}/{{ group.fields.length }}
                    </span>
                    <el-button
                      link
                      type="primary"
                      size="small"
                      class="group-quick-btn"
                      @click.stop="groupSelectAll(group.name, group.fields)"
                    >
                      {{ groupCheckedCount(group.name) === group.fields.length ? '清空' : '全选' }}
                    </el-button>
                  </div>
                </div>
                <div v-show="!designerCollapsed[group.name]" class="pool-group-body">
                  <div
                    v-for="f in group.fields"
                    :key="f.key"
                    class="pool-field"
                    :class="{ 'is-checked': designerChecked(f.key) }"
                    @click="toggleDesignerField(f.key, !designerChecked(f.key))"
                  >
                    <el-checkbox
                      :model-value="designerChecked(f.key)"
                      size="small"
                      @click.stop
                      @change="(v) => toggleDesignerField(f.key, v)"
                    />
                    <span class="field-dot" :class="'src-' + (f.source || 'subject')" :title="sourceTip(f.source)"></span>
                    <span class="field-label">{{ f.label }}</span>
                  </div>
                </div>
              </div>
            </template>
            <div v-if="!filteredDesignerGroups.length" class="pool-empty">未找到匹配字段</div>
          </div>
        </div>

        <!-- 右：设计区 -->
        <div class="designer-stage">
          <!-- 实时表头预览（所见即所得） -->
          <div class="stage-preview">
            <div class="stage-preview-title">
              <span>表头预览（与导出效果一致）</span>
              <span class="preview-count">{{ designerSelected.length }} 列</span>
            </div>
            <div class="preview-canvas">
              <div v-if="!designerSelected.length" class="preview-empty">从左侧勾选字段，此处实时显示导出表头</div>
              <template v-else>
                <!-- 多级表头：有分组时两行（分组行+字段名行），无分组时单行 -->
                <div v-if="previewHasGroup" class="preview-header-grid" :style="{ gridTemplateColumns: previewGridCols }">
                  <!-- 第一行：分组节点 + 无分组叶子（跨两行） -->
                  <template v-for="(node, ni) in designerHeaderTree" :key="'g' + ni">
                    <div v-if="node.type === 'group'" class="preview-group-cell"
                         :style="{ gridColumn: (node.colStart + 1) + ' / span ' + node.span, gridRow: '1' }">
                      {{ node.label }}
                    </div>
                    <div v-else class="preview-cell-span2"
                         :style="{ gridColumn: (node.colStart + 1), gridRow: '1 / span 2' }">
                      <span class="cell-dot" :class="'src-' + (node.leaf.source || 'subject')" :title="sourceTip(node.leaf.source)"></span>
                      <span class="cell-label">{{ node.leaf.label || node.leaf.key }}</span>
                    </div>
                  </template>
                  <!-- 第二行：分组节点的叶子字段 -->
                  <template v-for="(node, ni) in designerHeaderTree" :key="'f' + ni">
                    <template v-if="node.type === 'group'">
                      <div v-for="(child, ci) in node.children" :key="'c' + ni + '-' + ci" class="preview-field-cell"
                           :style="{ gridColumn: (child.colStart + 1), gridRow: '2' }">
                        <span class="cell-dot" :class="'src-' + (child.leaf.source || 'subject')" :title="sourceTip(child.leaf.source)"></span>
                        <span class="cell-label">{{ child.leaf.label || child.leaf.key }}</span>
                      </div>
                    </template>
                  </template>
                </div>
                <!-- 单行表头（无分组时保持原样） -->
                <div v-else class="preview-header-row">
                  <div v-for="h in designerPreviewHeaders" :key="h.key" class="preview-cell" :style="{ minWidth: previewCellWidth(h) + 'px' }">
                    <span class="cell-dot" :class="'src-' + (h.source || 'subject')" :title="sourceTip(h.source)"></span>
                    <span class="cell-label">{{ h.label || h.key }}</span>
                  </div>
                </div>
                <div class="preview-data-row" :style="{ gridTemplateColumns: previewGridCols }">
                  <div v-for="h in designerPreviewHeaders" :key="'d' + h.key" class="preview-data-cell">示例</div>
                </div>
                <div v-if="designerHasSummary" class="preview-summary-row" :style="{ gridTemplateColumns: previewGridCols }">
                  <div v-for="(h, i) in designerPreviewHeaders" :key="'s' + h.key" class="preview-summary-cell">
                    <span v-if="i === 0">合计</span>
                  </div>
                </div>
              </template>
            </div>
          </div>

          <!-- 列管理（分组式） -->
          <div class="stage-list">
            <div class="stage-list-title">
              <span>导出列（{{ designerSelected.length }}）· 分组数（{{ designerGroupList.filter(g => g.name).length }}）</span>
              <span class="stage-list-tip">拖拽手柄调整顺序 / 跨组移动 · 分组头可折叠·重命名·解散</span>
              <el-button type="primary" size="small" plain icon="Plus" @click="createNewGroup()" style="margin-left: 8px">新建分组</el-button>
            </div>
            <div class="stage-list-body">
              <div v-if="!designerSelected.length" class="stage-empty">未选择任何字段 — 从左侧勾选字段开始设计</div>

              <div
                v-for="group in designerGroupList"
                :key="group.name || '__ungrouped__'"
                class="col-group-block"
                :class="{ 'is-group-hover': designerSelectedGroup === group.name, 'is-ungrouped': !group.name }"
                @dragover.prevent="onGroupDragEnter(group.name)"
                @dragleave="onGroupDragLeave"
                @drop.prevent="dropToGroup(group.name)"
              >
                <!-- 分组头（非空分组） -->
                <div v-if="group.name" class="col-group-header">
                  <span class="group-fold" @click="toggleDesignerGroupCollapse(group.name)">
                    <el-icon><component :is="designerGroupCollapsed[group.name] ? 'ArrowRight' : 'ArrowDown'" /></el-icon>
                  </span>
                  <template v-if="designerRenamingGroup === group.name">
                    <el-input
                      v-model="designerRenameInput"
                      size="small"
                      class="col-group-rename-input"
                      @blur="finishRenameGroup(group.name)"
                      @keyup.enter="finishRenameGroup(group.name)"
                      maxlength="20"
                    />
                  </template>
                  <template v-else>
                    <span class="group-name" @dblclick="startRenameGroup(group.name)">{{ group.name }}</span>
                    <span class="group-count">{{ group.fields.length }} 列</span>
                  </template>
                  <div v-if="designerRenamingGroup !== group.name" class="group-actions">
                    <el-button icon="EditPen" circle size="small" text @click="startRenameGroup(group.name)" title="重命名分组" />
                    <el-button icon="Promotion" circle size="small" text type="success" @click="disbandGroup(group.name)" title="解散分组 · 字段提升为一级表头" />
                  </div>
                </div>

                <!-- 未分组区标题 -->
                <div v-if="!group.name" class="col-group-header col-group-ungrouped-title">
                  <span class="group-name">一级表头（无分组）</span>
                  <span class="group-count">{{ group.fields.length }} 列</span>
                  <span class="group-drop-hint" v-if="designerSelectedGroup === ''">· 拖到此处提升为一级表头</span>
                </div>

                <!-- 组内字段列表 -->
                <div v-show="group.name ? !designerGroupCollapsed[group.name] : true" class="col-group-items">
                  <div
                    v-for="f in group.fields"
                    :key="f.key"
                    class="col-manage-row"
                    :class="{ 'is-dragging': designerDragIdx === designerSelected.indexOf(f) }"
                    @dragover.prevent
                    @drop="designerDrop(designerSelected.indexOf(f))"
                    @dragend="designerDragIdx = -1"
                  >
                    <span class="drag-handle" title="拖拽调整顺序 / 跨组移动" draggable="true" @dragstart="designerDragStart(designerSelected.indexOf(f))"></span>
                    <el-input v-model="f.label" size="small" class="col-label-input" maxlength="30" placeholder="列名" />
                    <span class="col-width-label">列宽</span>
                    <el-input-number v-model="f.width" :min="6" :max="60" size="small" controls-position="right" style="width: 100px" />
                    <span class="col-width-unit">字符</span>
                    <div class="row-actions">
                      <el-button icon="Top" circle size="small" text :disabled="designerSelected.indexOf(f) === 0" @click="moveDesigner(designerSelected.indexOf(f), -1)" title="上移" />
                      <el-button icon="Bottom" circle size="small" text :disabled="designerSelected.indexOf(f) === designerSelected.length - 1" @click="moveDesigner(designerSelected.indexOf(f), 1)" title="下移" />
                      <el-button v-if="f.headerGroup" icon="Promotion" circle size="small" text type="success" @click="promoteToTop(designerSelected.indexOf(f))" title="提升为一级表头" />
                      <el-button v-else icon="Folder" circle size="small" text type="warning" @click="moveFieldToGroup(designerSelected.indexOf(f))" title="归入分组" />
                      <el-button icon="Close" circle size="small" type="danger" text @click="removeDesigner(designerSelected.indexOf(f))" title="移除列" />
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>
      <!-- 底部统计 + 操作 -->
      <div class="designer-footer">
        <div class="footer-info">
          <span>共 <b class="footer-count">{{ designerSelected.length }}</b> 列</span>
          <el-divider direction="vertical" />
          <span>来源：{{ designerSourceName }}</span>
          <el-divider direction="vertical" />
          <span>合计行：{{ designerHasSummary ? '是' : '否' }}</span>
          <el-divider direction="vertical" />
          <span class="footer-hint">「汇总」字段由系统计算 · 保存后即可在导出中使用</span>
        </div>
        <div class="footer-btns">
          <el-button size="small" @click="designerVisible = false">取消</el-button>
          <el-button size="small" type="success" :loading="designerExporting" @click="exportDesignerDirect">
            <el-icon><Download /></el-icon>&nbsp;直接导出
          </el-button>
          <el-button size="small" type="primary" :loading="designerSaving" @click="saveDesigner">
            {{ designerIsBuiltin ? '保存为自定义模板' : '保存修改' }}
          </el-button>
        </div>
      </div>
    </el-dialog>

    <!-- ═══════════ ⑥ 导出历史弹窗 ═══════════ -->
    <el-dialog v-model="logDialogVisible" title="导出历史" width="80%" append-to-body>
      <el-table v-loading="logLoading" :data="logList" border size="small" max-height="460">
        <el-table-column label="导出时间" prop="exportTime" width="150" />
        <el-table-column label="模板" prop="templateName" min-width="160" show-overflow-tooltip />
        <el-table-column label="筛选方案" prop="filterName" width="130">
          <template #default="{ row }">{{ row.filterName || '（未命名）' }}</template>
        </el-table-column>
        <el-table-column label="行数" prop="rowCount" width="70" align="right" />
        <el-table-column label="操作人" prop="exportBy" width="90" />
        <el-table-column label="文件名" prop="fileName" min-width="200" show-overflow-tooltip />
        <el-table-column label="操作" width="130" align="center" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" v-hasPermi="['report:report:export']" @click="handleReExport(row)">重导</el-button>
            <el-button link type="danger" size="small" v-hasPermi="['report:report:log']" @click="handleDeleteLog(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="logDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- ═══════════ ⑦ 导出弹窗（勾选条数确认；上报与否由工具栏「上报记录」复选框决定） ═══════════ -->
    <el-dialog v-model="exportDialogVisible" title="导出报表" width="520px" append-to-body :close-on-click-modal="false">
      <div class="export-confirm" v-if="currentTemplate">
        <el-alert type="info" :closable="false" show-icon>
          <template #title>
            <span>模板「{{ currentTemplate.templateName }}」命中 <b class="hint-strong">{{ previewTotal }}</b> 条记录</span>
          </template>
          <div class="export-tip">
            已勾选 <b class="ok">{{ checkedCount }}</b> 条 / 未勾选 <b class="no">{{ uncheckedCount }}</b> 条
            <span v-if="uncheckedCount" class="tip-sub">（未勾选记录不导出）</span>
            <span v-if="!previewRows.length" class="tip-sub">（当前无预览数据，请先调整筛选条件）</span>
          </div>
          <div v-if="isZdywTemplate && submitAsReport && !monthSubmitted" class="export-tip">
            本次导出将作为<b class="ok">上报记录</b>：未上报过的记录写入上报时间（已上报记录锁定跳过），并在服务器保存报表快照。
          </div>
          <div class="export-tip">
            合并方式：{{ mergeUnitCells ? '按单位合并（与预览一致）' : '不合并，按原始顺序逐条显示（与预览一致）' }}
          </div>
        </el-alert>
      </div>
      <template #footer>
        <el-button @click="exportDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="exporting || submitting" @click="confirmExport()">导出</el-button>
      </template>
    </el-dialog>

    <!-- ═══════════ ⑧ 上报记录弹窗（按批次 / 按记录 两个页签） ═══════════ -->
    <el-dialog v-model="submitDialogVisible" title="上报记录" width="88%" append-to-body>
      <el-tabs v-model="submitTab" @tab-change="handleSubmitTabChange">
        <!-- 页签一：按批次（一次「导出并上报领导」= 一个批次） -->
        <el-tab-pane label="按批次" name="batch">
          <el-table v-loading="submitLoading" :data="submitBatches" border size="small" max-height="460">
            <el-table-column label="批次号" prop="batchNo" width="150" />
            <el-table-column label="模板" prop="templateName" min-width="150" show-overflow-tooltip />
            <el-table-column label="上报时间" prop="submitTime" width="150" />
            <el-table-column label="操作人" width="90">
              <template #default="{ row }">{{ submitByText(row.submitBy) }}</template>
            </el-table-column>
            <el-table-column label="记录数" prop="projectCount" width="70" align="right" />
            <el-table-column label="筛选方案" prop="filterDesc" min-width="140" show-overflow-tooltip />
            <el-table-column label="备注" prop="remark" min-width="120" show-overflow-tooltip />
            <el-table-column label="快照" width="90" align="center">
              <template #default="{ row }">
                <el-button v-if="row.snapshotFile" link type="primary" size="small" @click="handleDownloadSnapshot(row)">下载</el-button>
                <el-tag v-else size="small" type="info" effect="plain">无</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="130" align="center" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" size="small" @click="handleViewSubmitDetail(row)">详情</el-button>
                <el-button v-if="isAdmin" link type="danger" size="small" @click="handleDeleteSubmitBatch(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <!-- 页签二：按记录（历史导入补录行没有批次，只在本页签可见） -->
        <el-tab-pane label="按记录" name="log">
          <div class="submit-log-bar">
            <el-input v-model="submitLogQuery.projectCode" placeholder="工程编号" clearable style="width: 200px"
                      @keyup.enter="handleSearchSubmitLog" @clear="handleSearchSubmitLog" />
            <el-button type="primary" :loading="submitLogLoading" @click="handleSearchSubmitLog">查询</el-button>
            <span class="submit-log-tip">
              「历史导入」行是导入时按到账时间补录的（非系统上报），不出现在批次里，可修改上报时间、不可删除
            </span>
          </div>
          <el-table v-loading="submitLogLoading" :data="submitLogs" border size="small" max-height="420">
            <el-table-column label="工程编号" prop="projectCode" width="150" />
            <el-table-column label="工程名称" prop="projectName" min-width="180" show-overflow-tooltip />
            <el-table-column label="单位名称" prop="unitName" min-width="150" show-overflow-tooltip />
            <el-table-column label="上报时间" width="130" align="center">
              <template #default="{ row }">{{ parseTime(row.submitTime, '{y}-{m}-{d}') || '—' }}</template>
            </el-table-column>
            <el-table-column label="来源" width="110" align="center">
              <template #default="{ row }">
                <el-tag v-if="!row.batchId" type="warning" size="small" effect="plain">历史导入</el-tag>
                <el-tag v-else type="success" size="small" effect="plain">系统上报</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="批次号" width="150" align="center">
              <template #default="{ row }">{{ row.batchNo || '—' }}</template>
            </el-table-column>
            <el-table-column label="操作人" width="100" show-overflow-tooltip>
              <template #default="{ row }">{{ submitByText(row.submitBy) }}</template>
            </el-table-column>
            <el-table-column v-if="isAdmin" label="操作" width="140" align="center" fixed="right">
              <template #default="{ row }">
                <el-button v-if="!row.batchId" link type="primary" size="small" @click="handleEditLogTime(row)">修改时间</el-button>
                <el-button v-else link type="danger" size="small" @click="handleDeleteSubmitLog(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <pagination v-show="submitLogTotal > 0" :total="submitLogTotal"
                      v-model:page="submitLogQuery.pageNum" v-model:limit="submitLogQuery.pageSize"
                      @pagination="loadSubmitLogs" />
        </el-tab-pane>
      </el-tabs>
      <template #footer>
        <el-button @click="submitDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- ═══════════ ⑧-1 修改历史上报时间（仅历史导入补录行） ═══════════ -->
    <el-dialog v-model="logTimeVisible" title="修改上报时间" width="440px" append-to-body>
      <el-form label-width="90px">
        <el-form-item label="工程编号">{{ logTimeForm.projectCode || '—' }}</el-form-item>
        <el-form-item label="上报时间">
          <el-date-picker v-model="logTimeForm.submitTime" type="date" value-format="YYYY-MM-DD"
                          placeholder="请选择上报时间" style="width: 100%" />
        </el-form-item>
      </el-form>
      <div class="log-time-tip">
        历史导入的定线项目在线下已上报过（一个定线项目只允许上报一次），此处仅用于修正取错的上报时间（如到账年份录错）。
      </div>
      <template #footer>
        <el-button @click="logTimeVisible = false">取消</el-button>
        <el-button type="primary" :loading="logTimeSaving" @click="handleSaveLogTime">保存</el-button>
      </template>
    </el-dialog>

    <!-- ═══════════ ⑨ 上报批次详情弹窗 ═══════════ -->
    <el-dialog v-model="submitDetailVisible" title="上报批次详情" width="82%" append-to-body>
      <template v-if="submitDetail">
        <el-descriptions :column="3" border size="small">
          <el-descriptions-item label="批次号">{{ submitDetail.batchNo }}</el-descriptions-item>
          <el-descriptions-item label="模板">{{ submitDetail.templateName }}</el-descriptions-item>
          <el-descriptions-item label="上报时间">{{ submitDetail.submitTime }}</el-descriptions-item>
          <el-descriptions-item label="操作人">{{ submitByText(submitDetail.submitBy) }}</el-descriptions-item>
          <el-descriptions-item label="记录数">{{ submitDetail.projectCount }}</el-descriptions-item>
          <el-descriptions-item label="备注">{{ submitDetail.remark || '—' }}</el-descriptions-item>
          <el-descriptions-item label="筛选方案" :span="3">{{ submitDetail.filterDesc || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-table v-loading="submitDetailLoading" :data="submitDetail.logs || []" border size="small" max-height="380" style="margin-top: 12px">
          <el-table-column label="工程编号" prop="projectCode" width="150" />
          <el-table-column label="工程名称" prop="projectName" min-width="180" show-overflow-tooltip />
          <el-table-column label="单位名称" prop="unitName" min-width="160" show-overflow-tooltip />
          <el-table-column label="上报时间" prop="submitTime" width="150" />
          <el-table-column v-if="isAdmin" label="操作" width="90" align="center">
            <template #default="{ row }">
              <el-button link type="danger" size="small" @click="handleDeleteSubmitLog(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </template>
      <template #footer>
        <el-button @click="submitDetailVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup name="Report">
import { saveAs } from 'file-saver'
import { ElMessageBox, ElLoading } from 'element-plus'
import { ArrowRight, ArrowDown, Search, Download } from '@element-plus/icons-vue'
import {
  getFieldPool, listReportTemplate, getReportTemplate, saveReportTemplate, delReportTemplate, saveTemplateDefaultFilter,
  listReportFilter, getReportFilter, saveReportFilter, delReportFilter, renameReportFilter,
  previewReport, exportReport, exportReportByConfig, listReportLog, reExportReport, delReportLog,
  submitReport, listSubmitBatch, getSubmitBatch, downloadSnapshot, delSubmitBatch, delSubmitLog,
  listSubmitLog, updateSubmitLogTime
} from '@/api/report/report'
import { categoryTreeselect } from '@/api/project/category'
import useUserStore from '@/store/modules/user'
import { checkRole } from '@/utils/permission'
import { submitByText } from '@/utils/projStatus'

const { proxy } = getCurrentInstance()
const userStore = useUserStore()

/* 筛选方案下拉的特殊值：代表「当前模板的默认筛选」（存于 template.default_filter） */
const DEFAULT_FILTER_ID = '__default__'

/* ═══════════ 筛选器映射：字段池 key → 后端筛选参数 ═══════════ */
const FILTER_MAP = {
  projectCode: { widget: 'input', mapKey: 'projectCode' },
  projectName: { widget: 'input', mapKey: 'projectName' },
  /* ⚠️ 原 engineeringProject（类别文本，精确匹配 p.engineering_project）已下线：
     它与 projectCategoryId 同语义且显示名相同，会造成重复筛选项。
     项目类别筛选统一走下面 projectCategoryId（按类别 id 匹配），文本列只作报表列。
     此处不要再加回 —— 旧筛选方案的 selected 里若含它会被 filterableKeys 过滤掉。 */
  clientUnit: { widget: 'input', mapKey: 'clientUnit' },
  contactName: { widget: 'input', mapKey: 'contactName' },
  contactPhone: { widget: 'input', mapKey: 'contactPhone' },
  projectLocation: { widget: 'input', mapKey: 'projectLocation' },
  leaderName: { widget: 'input', mapKey: 'leaderName' },
  /* 项目类别（小类）：支持多选（后端按逗号拆分 → project_category_id in (...)） */
  projectCategoryId: { widget: 'multiSelect', mapKey: 'categoryId', source: 'category' },
  projectStatus: { widget: 'multiSelect', mapKey: 'projectStatus' },
  /* 项目性质（proj_project.project_nature）：市场性任务 normal / 指令性任务 mandate
     —— 与「委托单位性质」是两个不同字段。控件单值下拉，选项取自后端字段池 options。
     SQL 侧写成 in(...) 拆分，将来要改多选只需把 widget 换成 multiSelect。 */
  projectNature: { widget: 'select', mapKey: 'projectNature' },
  /* 上报状态（已上报/未上报）：与「上报时间」列同源，后端 SQL 判定的服务端筛选，导出同样生效 */
  submitStatus: { widget: 'select', mapKey: 'submitStatus', source: 'field' },
  contractNo: { widget: 'input', mapKey: 'contractNo' },
  contractName: { widget: 'input', mapKey: 'contractName' },
  contractPeriod: { widget: 'input', mapKey: 'contractPeriod' },
  paymentTerms: { widget: 'input', mapKey: 'paymentTerms' },
  isSettled: { widget: 'select', mapKey: 'isSettled', source: 'field' },
  contractAmount: { widget: 'numberRange', range: ['contractAmountMin', 'contractAmountMax'] },
  signDate: { widget: 'daterange', range: ['signDateBegin', 'signDateEnd'] },
  entrustDate: { widget: 'daterange', range: ['entrustDateBegin', 'entrustDateEnd'] },
  auditDate: { widget: 'daterange', range: ['auditDateBegin', 'auditDateEnd'] },
  finishDate: { widget: 'daterange', range: ['finishDateBegin', 'finishDateEnd'] },
  archiveDate: { widget: 'daterange', range: ['archiveDateBegin', 'archiveDateEnd'] },
  assignDate: { widget: 'daterange', range: ['assignDateBegin', 'assignDateEnd'] },
  createTime: { widget: 'daterange', range: ['createTimeBegin', 'createTimeEnd'] },
  closeTime: { widget: 'daterange', range: ['closeTimeBegin', 'closeTimeEnd'] },
  /* 拟上报时间（付款笔级 proj_payment.plan_report_month）：到账信息编辑弹窗填写；未填的笔不计入（需求 2026-11-23） */
  // 拟上报时间是「付款笔级年月」（proj_payment.plan_report_month，YYYY-MM）⇒ 控件用年月区间，不选到日
  planReportTime: { widget: 'daterange', month: true, range: ['planReportTimeBegin', 'planReportTimeEnd'] },
  /* 关联定线项目时间段：系统关联取定线项目创建时间；手工编号按其编号里的年份（见后端 relatedProjStartExpr / EndExpr） */
  relatedProjectCreate: { widget: 'daterange', range: ['relatedProjectCreateBegin', 'relatedProjectCreateEnd'] },
  receivedAmount: { widget: 'numberRange', range: ['receivedAmountMin', 'receivedAmountMax'] },
  lastPayTime: { widget: 'daterange', range: ['lastPayTimeBegin', 'lastPayTimeEnd'] },
  pendingAmount: { widget: 'numberRange', range: ['pendingAmountMin', 'pendingAmountMax'] },
  totalInvoiceAmount: { widget: 'numberRange', range: ['totalInvoiceAmountMin', 'totalInvoiceAmountMax'] },
  invoiceFlag: { widget: 'select', mapKey: 'invoiceFlag', source: 'field' },
  settlementStatus: { widget: 'select', mapKey: 'settlementStatus', source: 'field' },
  debtMonths: { widget: 'number', mapKey: 'debtMonths', placeholder: '完工至今 ≥ 月数' },
  /* 项目维度结算字段（项目金额 = 外部产值合计，内部产值仅内部参考） */
  projectSettleAmount: { widget: 'numberRange', range: ['projectSettleAmountMin', 'projectSettleAmountMax'] },
  projectPendingAmount: { widget: 'numberRange', range: ['projectPendingAmountMin', 'projectPendingAmountMax'] },
  projectArrearsAmount: { widget: 'numberRange', range: ['projectArrearsAmountMin', 'projectArrearsAmountMax'] },
  projectOverpaidAmount: { widget: 'numberRange', range: ['projectOverpaidAmountMin', 'projectOverpaidAmountMax'] },
  projectSettleStatus: { widget: 'select', mapKey: 'projectSettleStatus', source: 'field' }
}

/* ═══════════ 状态 ═══════════ */
const fieldPool = ref([])
const builtinTemplates = ref([])
const customTemplates = ref([])
const currentTemplateId = ref(null)
const currentTemplate = ref(null)
const filterSchemes = ref([])
const currentFilterId = ref(null)
const currentFilterSchemeName = ref('')
const selectedFilterKeys = ref([])     // 启用的筛选字段（有序）
const filterValues = reactive({})      // 扁平后端键 → 值（与保存的 filterConfig.values 一致）
/* 标记为「或」的筛选字段 key：这些条件之间取并集，其余条件仍是交集
   最终语义 = (其余条件 AND ...) AND (这些条件 OR ...)，未标记时与历史行为完全一致 */
const orFilterKeys = ref([])
const previewRows = ref([])
const previewTotal = ref(0)
const previewLoading = ref(false)
const headerTree = ref([])          // 多级表头树（后端 preview 返回）
const previewTableRef = ref(null)   // 预览表格引用（勾选全选）
const previewCodes = ref([])        // 当前页工程编号（与后端 rows 顺序一致；拆行时同一项目多行共享同一编号）
const previewGroupSizes = ref([])   // 与 previewRows 对齐：每行所属项目的拆行数（>1 = 到账拆行，需合并其它列）
const submittedMap = reactive({})   // { projectCode: submitTime } 已上报状态（真实上报记录）
const submitSourceMap = reactive({}) // { projectCode: 'log' | 'history' } 上报状态来源（与「上报时间」列同源）
/* 跨页累加的「排除集」：用户主动取消勾选的工程编号（导出 = 命中全集 − 排除集；翻页不丢勾选） */
const excludedCodes = ref(new Set())
/* 预览分页（服务端分页，每次只取一页） */
const previewPage = reactive({ pageNum: 1, pageSize: 20 })
/* 程序化回填勾选状态期间，忽略 el-table 的 selection-change，避免误同步 */
let suppressSel = false
const exporting = ref(false)
const submitting = ref(false)
const categoryOptions = ref([])
/* 下拉选项类加载（字段池/模板/筛选方案/类别）统一遮罩，绑定模板两个 el-select */
const optionsLoading = ref(false)
/* 筛选方案保存/另存为按钮遮罩（与上报记录弹窗的 submitLoading 区分开） */
const filterSaving = ref(false)

/* 导出弹窗 + 工具栏「上报记录」复选框 */
const exportDialogVisible = ref(false)
const submitAsReport = ref(false)   // 「上报记录」复选框（工具栏，仅 zdyw 模板显示）
const monthSubmitted = ref(false)   // 当月是否已上报过（后端 preview 返回，控制复选框置灰）

/* 上报记录弹窗 */
const submitDialogVisible = ref(false)
const submitTab = ref('batch')      // batch=按批次 / log=按记录
const submitLoading = ref(false)
const submitBatches = ref([])
const submitDetailVisible = ref(false)
const submitDetail = ref(null)
const submitDetailLoading = ref(false)

/* 上报记录弹窗 · 按记录页签（含历史导入补录行：batchId 为空） */
const submitLogs = ref([])
const submitLogLoading = ref(false)
const submitLogTotal = ref(0)
const submitLogQuery = reactive({ pageNum: 1, pageSize: 20, projectCode: '' })

/* 修改历史上报时间（仅历史导入补录行可改） */
const logTimeVisible = ref(false)
const logTimeSaving = ref(false)
const logTimeForm = reactive({ id: null, projectCode: '', submitTime: '' })

/* 筛选设置弹窗 */
const filterDialogVisible = ref(false)
const filterDraft = ref([])

/* 字段设计器弹窗 */
const designerVisible = ref(false)
const designerSaving = ref(false)
const designerExporting = ref(false)
const designerName = ref('')
const designerIsBuiltin = ref(true)
const designerBaseId = ref(null)
const designerSourceName = ref('')
const designerHasSummary = ref(true)
const designerList = ref([])
const designerSearch = ref('')
const designerCollapsed = reactive({})
const designerDragIdx = ref(-1)
const designerGroupCollapsed = reactive({})
const designerRenamingGroup = ref('')
const designerRenameInput = ref('')
const designerSelectedGroup = ref('')


/* 导出历史弹窗 */
const logDialogVisible = ref(false)
const logLoading = ref(false)
const logList = ref([])

/* ═══════════ 计算属性 ═══════════ */
const isCustomTemplate = computed(() => currentTemplate.value?.templateType === 'custom')

/* 预览总页数（服务端分页） */
const previewPageCount = computed(() => Math.max(1, Math.ceil(previewTotal.value / (previewPage.pageSize || 20))))

/* 本次导出「已勾选」条数 = 命中总数 − 跨页排除数 */
const checkedCount = computed(() => Math.max(0, previewTotal.value - excludedCodes.value.size))

/* 去勾选（排除）条数，供导出弹窗提示 */
const uncheckedCount = computed(() => excludedCodes.value.size)

/* 是否「只定未验及补之前扣除项目」报表（zdyw_report）：唯一支持上报的模板 */
const isZdywTemplate = computed(() => (currentTemplate.value?.templateFile || '').toLowerCase().includes('zdyw_report'))

/* 是否单位合并类内置模板（zdyw/byx/yhdz）：导出弹窗显示「按单位合并单元格」开关 */
const isUnitMergeTemplate = computed(() => {
  const tpl = currentTemplate.value
  if (!tpl || tpl.templateType === 'custom') return false
  const f = (tpl.templateFile || '').toLowerCase()
  return f.includes('zdyw_report') || f.includes('byx_report') || f.includes('yhdz_report')
})

/* 按单位合并开关：默认关闭；每个模板记忆上次选择（localStorage） */
const mergeUnitCells = ref(false)
const MERGE_UNIT_KEY = 'report:mergeUnitCells:'
function loadSavedMergeUnit(templateId) {
  try { return localStorage.getItem(MERGE_UNIT_KEY + templateId) === '1' } catch (e) { return false }
}
function saveMergeUnit(templateId, val) {
  try { localStorage.setItem(MERGE_UNIT_KEY + templateId, val ? '1' : '0') } catch (e) { /* ignore */ }
}

/* 上报状态列仅「只定未验及补之前扣除项目」(zdyw) 与「补验线」(byx) 模板显示 */
const showSubmitStatus = computed(() => {
  const f = (currentTemplate.value?.templateFile || '').toLowerCase()
  return f.includes('zdyw_report') || f.includes('byx_report')
})

/* 切换模板时重置「上报记录」勾选，恢复该模板的「按单位合并」记忆选择 */
watch(currentTemplateId, (id) => {
  submitAsReport.value = false
  mergeUnitCells.value = loadSavedMergeUnit(id)
})

/* 预览区「按单位合并单元格」开关：实时联动预览（后端重排 + 前端合并渲染），并记忆选择 */
function onMergeToggle(val) {
  saveMergeUnit(currentTemplateId.value, val)
  resetPreviewPaging()
  doPreview()
}

/* 管理员：可删除上报批次 / 单条上报记录 */
const isAdmin = computed(() => checkRole(['admin']))

/* 默认方案下拉文案：模板 defaultFilter 是否已保存过内容 */
const templateDefaultFilterLabel = computed(() => {
  const raw = currentTemplate.value?.defaultFilter
  if (!raw) return '默认方案（未设置）'
  const s = String(raw).trim()
  if (!s || s === '{}' || s === 'null' || s === '""') return '默认方案（未设置）'
  return '默认方案'
})

/* 当前是否处于「模板默认筛选」编辑状态 */
const isDefaultFilterMode = computed(() => currentFilterId.value === DEFAULT_FILTER_ID)

/* 当前选中的自定义方案（仅「我的方案」可删，模板默认方案不可删） */
const currentScheme = computed(() => {
  if (!currentFilterId.value || currentFilterId.value === DEFAULT_FILTER_ID) return null
  return filterSchemes.value.find(f => f.id === currentFilterId.value) || null
})

/* 仅创建者可删：方案 createBy === 当前登录用户名 */
const canDeleteFilter = computed(() => !!currentScheme.value && currentScheme.value.createBy === userStore.name)

/* 仅创建者可重命名（与删除同一归属口径） */
const canRenameFilter = computed(() => !!currentScheme.value && currentScheme.value.createBy === userStore.name)

/* 当前真正可作筛选字段的 key 集合（后端字段池 filterable=true 且前端已配控件），
   与 filterableGroups 同口径——新增筛选字段只需在后端的 FILTER_MAP 与字段池同步，无需改此处。 */
const filterableKeys = computed(() => {
  const s = new Set()
  fieldPool.value.forEach(f => { if (f.filterable && FILTER_MAP[f.key]) s.add(f.key) })
  return s
})

const filterableGroups = computed(() => {
  const groups = new Map()
  fieldPool.value.forEach(f => {
    if (!f.filterable || !FILTER_MAP[f.key]) return
    if (!groups.has(f.group)) groups.set(f.group, [])
    groups.get(f.group).push(f)
  })
  return Array.from(groups.entries()).map(([name, fields]) => ({ name, fields }))
})

/* 字段库：搜索过滤后的分组 */
const filteredDesignerGroups = computed(() => {
  const kw = designerSearch.value.trim().toLowerCase()
  const groups = new Map()
  designerList.value.forEach(f => {
    if (kw && !(f.label.toLowerCase().includes(kw) || f.key.toLowerCase().includes(kw))) return
    if (!groups.has(f.group)) groups.set(f.group, [])
    groups.get(f.group).push(f)
  })
  return Array.from(groups.entries()).map(([name, fields]) => ({ name, fields }))
})

/* 字段库：分组折叠 + 已选进度 */
function toggleGroupCollapse(name) {
  designerCollapsed[name] = !designerCollapsed[name]
}
function groupSelectAll(groupName, fields) {
  const allChecked = groupCheckedCount(groupName) === fields.length
  fields.forEach(f => {
    const item = designerList.value.find(x => x.key === f.key)
    if (item) item.checked = !allChecked
  })
}
function groupCheckedCount(name) {
  return designerList.value.filter(f => f.group === name && f.checked).length
}

/* 字段来源语义（悬停提示） */
function sourceTip(src) {
  return { subject: '基础字段', agg: '系统汇总计算', dynamic: '动态扩展字段' }[src] || '字段'
}

/* 设计区：实时表头预览模型（与自定义模板导出一致：单级表头） */
const designerPreviewHeaders = computed(() => designerSelected.value.map(f => ({
  key: f.key,
  label: f.label,
  source: f.source,
  width: f.width || 14,
  headerGroup: f.headerGroup || ''
})))

/* 多级表头分组树（前端版，逻辑与后端 buildHeaderTree 一致，附带 colStart 用于 grid 定位） */
const designerHeaderTree = computed(() => {
  const headers = designerPreviewHeaders.value
  const tree = []
  let i = 0
  let colIdx = 0
  while (i < headers.length) {
    const h = headers[i]
    const g = h.headerGroup || ''
    if (!g) {
      tree.push({ type: 'leaf', leaf: h, colStart: colIdx })
      colIdx++
      i++
      continue
    }
    const children = []
    const startCol = colIdx
    while (i < headers.length && (headers[i].headerGroup || '') === g) {
      children.push({ leaf: headers[i], colStart: colIdx })
      colIdx++
      i++
    }
    tree.push({ type: 'group', label: g, children, colStart: startCol, span: children.length })
  }
  return tree
})

/* 预览是否有分组列（决定表头是单行还是两行） */
const previewHasGroup = computed(() => designerHeaderTree.value.some(n => n.type === 'group'))
function previewCellWidth(h) {
  return Math.max(64, (h.width || 14) * 9)
}
const previewGridCols = computed(() =>
  designerPreviewHeaders.value.map(h => previewCellWidth(h) + 'px').join(' ')
)

const designerSelected = computed(() => designerList.value.filter(f => f.checked))

const hasAnyFilterValue = computed(() => selectedFilterKeys.value.some(fk => {
  const meta = FILTER_MAP[fk]
  if (!meta) return false
  if (meta.widget === 'daterange' || meta.widget === 'numberRange') {
    return meta.range.some(k => filterValues[k] !== undefined && filterValues[k] !== null && filterValues[k] !== '')
  }
  const v = filterValues[meta.mapKey]
  return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)
}))

/* ═══════════ 初始化 ═══════════ */
async function init() {
  // 四个下拉选项加载统一用 optionsLoading 接管，避免单个函数各自开关导致 Promise.all 提前复位
  optionsLoading.value = true
  try {
    await Promise.all([loadFieldPool(), loadTemplates(), loadFilters(), loadCategories()])
  } finally {
    optionsLoading.value = false
  }
  if (builtinTemplates.value.length) {
    currentTemplateId.value = builtinTemplates.value[0].id
    await onTemplateChange()
  }
}
init()

async function loadFieldPool() {
  const res = await getFieldPool()
  fieldPool.value = res?.data || []
}

async function loadTemplates() {
  const res = await listReportTemplate({})
  const list = res?.data || []
  builtinTemplates.value = list.filter(t => t.templateType === 'builtin')
  customTemplates.value = list.filter(t => t.templateType === 'custom')
}

async function loadFilters() {
  const res = await listReportFilter({})
  filterSchemes.value = res?.data || []
}

async function loadCategories() {
  try {
    const res = await categoryTreeselect()
    const tree = res?.data || []
    const flat = []
    /* 仅收集小类（depth===1）作为「项目类别」筛选项，与项目编辑页 subCategoryOptions 同源同范围（不含大类） */
    const walk = (nodes, depth) => {
      ;(nodes || []).forEach(n => {
        if (depth === 1) {
          flat.push({ value: n.id, label: n.label })
        }
        if (n.children && n.children.length) walk(n.children, depth + 1)
      })
    }
    walk(tree, 0)
    categoryOptions.value = flat
  } catch (e) {
    categoryOptions.value = []
  }
}

function fieldPoolMeta(key) {
  return fieldPool.value.find(f => f.key === key)
}

/* ═══════════ 模板切换 / 预览 ═══════════ */
async function onTemplateChange() {
  if (!currentTemplateId.value) {
    currentTemplate.value = null
    previewRows.value = []
    previewTotal.value = 0
    headerTree.value = []
    return
  }
  previewLoading.value = true
  try {
    const res = await getReportTemplate(currentTemplateId.value)
    currentTemplate.value = res?.data || null
    // 切换模板 → 自动回到「模板默认方案」并加载其默认筛选
    currentFilterId.value = DEFAULT_FILTER_ID
    applyDefaultFilter(false)
  } finally {
    previewLoading.value = false
  }
  resetPreviewPaging()
  doPreview()
}

let previewTimer = null
let previewSeq = 0 // 预览请求序号：丢弃过期响应，防止并发预览乱序覆盖
function debouncePreview() {
  clearTimeout(previewTimer)
  // 筛选条件变化 ⇒ 回到第 1 页并清空跨页排除集
  previewTimer = setTimeout(() => { resetPreviewPaging(); doPreview() }, 400)
}

/* 预览跳页 / 改每页条数：保留「排除集」，仅重取当前页 */
function onPreviewPageChange() {
  doPreview()
}

/* 重置预览分页与跨页排除集（切换模板 / 改筛选 / 切合并开关时调用） */
function resetPreviewPaging() {
  previewPage.pageNum = 1
  excludedCodes.value = new Set()
}

/* 勾选/取消「上报记录」：重取预览，使未上报行的「上报时间」列随之显示/隐藏当月 */
function onSubmitAsReportChange() {
  doPreview()
}

async function doPreview() {
  if (!currentTemplateId.value) return
  const seq = ++previewSeq
  previewLoading.value = true
  try {
    const res = await previewReport({
      templateId: currentTemplateId.value,
      filter: buildBackendFilter(),
      pageNum: previewPage.pageNum,
      pageSize: previewPage.pageSize,
      // 预览与导出同一开关：开启时后端按单位排序 + 到账时间输出单位汇总文案
      mergeUnitCells: mergeUnitCells.value,
      // 勾选「上报记录」时：未上报行的「上报时间」列按报表年月显示（仅 zdyw 模板有效）
      fillSubmitMonth: submitAsReport.value && isZdywTemplate.value
    })
    if (seq !== previewSeq) return // 已有更新的预览请求，丢弃本次过期响应
    const d = res?.data || {}
    currentTemplate.value = d.template
    previewTotal.value = d.total || 0
    headerTree.value = d.headerTree || []
    previewCodes.value = d.codes || []
    previewGroupSizes.value = d.groupSizes || []
    // 已上报状态表 { code: submitTime }
    Object.keys(submittedMap).forEach(k => delete submittedMap[k])
    Object.assign(submittedMap, d.submitted || {})
    // 上报状态来源 { code: 'log' | 'history' }：与「上报时间」列同源，避免两列口径矛盾
    Object.keys(submitSourceMap).forEach(k => delete submitSourceMap[k])
    Object.assign(submitSourceMap, d.submitSource || {})
    // 当月是否已上报过：置灰工具栏复选框并取消勾选
    monthSubmitted.value = !!d.monthSubmitted
    if (monthSubmitted.value) submitAsReport.value = false
    // 组装预览行：按 groupSizes 标记拆行组首行（__grpHead），供「其它列合并」与勾选使用
    const arr = d.rows || []
    const rows = []
    let i = 0
    while (i < arr.length) {
      const gs = Math.max(1, Number(previewGroupSizes.value[i]) || 1)
      for (let k = 0; k < gs && i + k < arr.length; k++) {
        const idx = i + k
        const o = {}
        ;(arr[idx] || []).forEach((v, ci) => { o['c' + ci] = v })
        o.__code = previewCodes.value[idx] || ''
        o.__grpSize = gs
        o.__grpHead = k === 0
        o.__submitted = !!submittedMap[o.__code]
        o.__submitSource = submitSourceMap[o.__code] || ''
        rows.push(o)
      }
      i += gs
    }
    // 合计行（后端按全量筛选数据、与导出 Excel 同口径计算）：追加为预览末行，所见即所得
    if (Array.isArray(d.summaryRow) && d.summaryRow.length) {
      const s = {}
      d.summaryRow.forEach((v, ci) => { s['c' + ci] = v })
      s.__summary = true
      s.__grpSize = 1
      s.__grpHead = false
      s.__code = ''
      rows.push(s)
    }
    previewRows.value = rows
    // 回填勾选：默认全选，再按跨页「排除集」取消勾选（拆行项目仅首行可勾选）
    nextTick(() => {
      const tbl = previewTableRef.value
      if (!tbl) return
      suppressSel = true
      tbl.clearSelection()
      tbl.toggleAllSelection()
      rows.forEach(r => {
        if (r.__grpHead && r.__code && excludedCodes.value.has(r.__code)) {
          tbl.toggleRowSelection(r, false)
        }
      })
      nextTick(() => { suppressSel = false })
    })
  } catch (e) {
    // 错误已由拦截器提示
  } finally {
    if (seq === previewSeq) previewLoading.value = false
  }
}

/* 预览勾选变化：把当前页勾选状态并入跨页「排除集」（取消勾选 ⇒ 加入排除；重新勾上 ⇒ 移出排除） */
function onSelectionChange(rows) {
  if (suppressSel) return
  const sel = new Set((rows || []).map(r => r.__code).filter(Boolean))
  const pageCodes = [...new Set(previewRows.value.filter(r => r.__grpHead && r.__code).map(r => r.__code))]
  const next = new Set(excludedCodes.value)
  pageCodes.forEach(c => {
    if (sel.has(c)) next.delete(c)
    else next.add(c)
  })
  excludedCodes.value = next
}

/* 拆行模板：同一项目仅首行可勾选，尾行不可单独勾选（避免同项目勾选状态不一致） */
function previewSelectable(row) {
  if (row.__summary) return false // 合计行不参与勾选/导出选择
  return row.__grpSize <= 1 || row.__grpHead
}

/* 合计行样式标记（与导出 Excel 的合计行对应） */
function previewRowClassName({ row }) {
  return row.__summary ? 'preview-summary-tr' : ''
}

/* ═══════════ 筛选值构建（后端扁平键） ═══════════ */
function buildBackendFilter(withName = false) {
  const f = {}
  selectedFilterKeys.value.forEach(fk => {
    const meta = FILTER_MAP[fk]
    if (!meta) return
    if (meta.widget === 'daterange') {
      const b = filterValues[meta.range[0]]
      const e = filterValues[meta.range[1]]
      if (b) f[meta.range[0]] = b
      if (e) f[meta.range[1]] = e
    } else if (meta.widget === 'numberRange') {
      const b = filterValues[meta.range[0]]
      const e = filterValues[meta.range[1]]
      if (b !== undefined && b !== null && b !== '') f[meta.range[0]] = String(b)
      if (e !== undefined && e !== null && e !== '') f[meta.range[1]] = String(e)
    } else {
      const v = filterValues[meta.mapKey]
      if (v === undefined || v === null || v === '') return
      f[meta.mapKey] = Array.isArray(v) ? v.join(',') : String(v)
    }
  })
  if (withName && currentFilterSchemeName.value) f._filterName = currentFilterSchemeName.value
  // 「或」条件组：字段名 → 后端键（后端按此把条件放进 OR 段）
  const orKeys = expandOrKeys()
  if (orKeys.length) f.orFields = orKeys
  return f
}

function selectOptions(fk) {
  const meta = FILTER_MAP[fk]
  if (meta.source === 'category') return Object.fromEntries(categoryOptions.value.map(o => [o.value, o.label]))
  const pool = fieldPoolMeta(fk)
  return pool?.options || {}
}

function dateRangeValue(fk) {
  const meta = FILTER_MAP[fk]
  // 年月区间控件只认 YYYY-MM：历史筛选方案里若存的是 YYYY-MM-DD，回显时截断到月，避免控件显示空白
  const norm = v => (v === undefined || v === null || v === '') ? null : (meta.month ? String(v).slice(0, 7) : String(v))
  const b = norm(filterValues[meta.range[0]])
  const e = norm(filterValues[meta.range[1]])
  return b && e ? [b, e] : null
}

/* 受控绑定辅助：v-model 的目标必须是简单 member expression（a.b / a[key]），
   动态字段筛选统一用 :model-value + @update:model-value 替代 v-model 动态索引（fv/setFv） */
function fv(key) {
  return filterValues[key] ?? null
}
function setFv(key, val) {
  filterValues[key] = val ?? null
}

function onDateRangeChange(fk, val) {
  const meta = FILTER_MAP[fk]
  if (val && val.length === 2) {
    filterValues[meta.range[0]] = val[0]
    filterValues[meta.range[1]] = val[1]
  } else {
    filterValues[meta.range[0]] = null
    filterValues[meta.range[1]] = null
  }
  debouncePreview()
}

function clearFilterValues() {
  Object.keys(filterValues).forEach(k => { filterValues[k] = null })
  debouncePreview()
}

/* ═══════════ 筛选方案 ═══════════ */

/* 回填反序列化：multiSelect 保存时被 join(',') 成字符串，回填需还原为数组，
   否则 el-select multiple 绑定字符串显示为空（预览/导出不受影响，仅 UI 显示问题） */
function deserializeFilterValue(k, v) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v === 'string') {
    for (const fk in FILTER_MAP) {
      const meta = FILTER_MAP[fk]
      if (meta && meta.mapKey === k && meta.widget === 'multiSelect') {
        return v.split(',').filter(Boolean)
      }
    }
  }
  return v
}

/* 回填筛选值（自定义方案 / 模板默认方案共用） */
function applyFilterConfig(cfg) {
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) cfg = {}
  /* ⚠️ 必须同时按 filterableKeys 过滤，不能只判 FILTER_MAP[k]：
     旧筛选方案（如 2026-10-27 下线 engineeringProject 之前保存的）里可能残留已不是筛选字段的 key，
     只判 FILTER_MAP 会让它进入 selectedFilterKeys —— 界面上不显示（filterableGroups 不含它），
     但 buildBackendFilter 会照样提交，等于挂了个用户看不见的查询条件。
     fieldPool 尚未加载时（size=0）降级为只判 FILTER_MAP，避免误清空。 */
  const pool = filterableKeys.value
  selectedFilterKeys.value = (cfg.selected || [])
    .filter(k => FILTER_MAP[k] && (pool.size === 0 || pool.has(k)))
  Object.keys(filterValues).forEach(k => { filterValues[k] = null })
  // orFields 是结构而非筛选项，不回填进 filterValues（旧方案里可能残留在 values 中）
  Object.keys(cfg.values || {}).forEach(k => {
    if (k === 'orFields') return
    filterValues[k] = deserializeFilterValue(k, cfg.values[k])
  })
  // 「或」标记：只保留仍在启用列表里的（方案跨模板套用时可能有已失效的字段）
  orFilterKeys.value = (cfg.orFields || []).filter(k => selectedFilterKeys.value.includes(k))
}

/* 切换某筛选字段的「或」标记 */
function toggleOrKey(fk, on) {
  const i = orFilterKeys.value.indexOf(fk)
  if (on && i < 0) orFilterKeys.value.push(fk)
  else if (!on && i >= 0) orFilterKeys.value.splice(i, 1)
  debouncePreview()
}

/* 「或」字段 → 后端键数组（daterange/numberRange 展开成 Begin/End、Min/Max） */
function expandOrKeys() {
  const out = []
  orFilterKeys.value.forEach(k => {
    const meta = FILTER_MAP[k]
    if (!meta || !selectedFilterKeys.value.includes(k)) return
    if (meta.range) meta.range.forEach(r => out.push(r))
    else if (meta.mapKey) out.push(meta.mapKey)
  })
  return out
}

async function onFilterChange(id) {
  currentFilterId.value = id
  if (!id) {
    currentFilterSchemeName.value = ''
    clearFilterValues()
    return
  }
  if (id === DEFAULT_FILTER_ID) {
    applyDefaultFilter(true)
    return
  }
  // 拉取方案配置期间用预览遮罩反馈，随后交由 doPreview 接管
  previewLoading.value = true
  try {
    const res = await getReportFilter(id)
    const detail = res?.data || {}
    let cfg = {}
    try { cfg = JSON.parse(detail.filterConfig || '{}') } catch (e) { cfg = {} }
    // 跨模板套用全局方案：忽略当前不可用的筛选字段，轻提示
    const unknownCount = (cfg.selected || []).filter(k => !FILTER_MAP[k]).length
    applyFilterConfig(cfg)
    currentFilterSchemeName.value = detail.filterName
    clearTimeout(previewTimer)
    resetPreviewPaging()
    await doPreview()
    if (unknownCount > 0) {
      proxy.$modal.msgWarning(`${unknownCount} 个筛选条件在当前模板不可用，已自动忽略`)
    }
  } finally {
    previewLoading.value = false
  }
}

/* 加载模板默认筛选（template.default_filter）填充筛选表单 */
function applyDefaultFilter(withPreview = true) {
  const tpl = currentTemplate.value
  let cfg = {}
  try { cfg = JSON.parse(tpl?.defaultFilter || '{}') } catch (e) { cfg = {} }
  applyFilterConfig(cfg)
  currentFilterSchemeName.value = '模板默认方案'
  if (withPreview) {
    clearTimeout(previewTimer)
    resetPreviewPaging()
    doPreview()
  }
}

/* 收集当前筛选表单的配置结构（与保存方案一致的 JSON 字符串） */
function buildFilterConfigJson() {
  const values = buildBackendFilter()
  delete values.orFields   // 「或」标记单独存顶层，不混进筛选值
  return JSON.stringify({
    selected: [...selectedFilterKeys.value],
    values,
    orFields: [...orFilterKeys.value]
  })
}

async function saveFilterScheme() {
  filterSaving.value = true
  try {
  // ① 模板默认方案模式：直接保存到模板 default_filter（无需命名）
  if (isDefaultFilterMode.value) {
    if (!currentTemplateId.value) { proxy.$modal.msgWarning('请先选择模板'); return }
    await saveTemplateDefaultFilter(currentTemplateId.value, { defaultFilter: buildFilterConfigJson() })
    proxy.$modal.msgSuccess('已保存为「' + (currentTemplate.value?.templateName || '') + '」的模板默认筛选')
    // 刷新模板（更新 defaultFilter，下拉文案同步去掉「未设置」）
    const res = await getReportTemplate(currentTemplateId.value)
    currentTemplate.value = res?.data || null
    return
  }
  // ② 自定义方案：更新该方案
  if (currentFilterId.value) {
    const { value } = await ElMessageBox.prompt(
      `将更新方案「${currentFilterSchemeName.value}」的筛选配置`,
      '保存筛选方案',
      { confirmButtonText: '更新方案', cancelButtonText: '取消', inputValue: currentFilterSchemeName.value || '' }
    )
    if (!value || !value.trim()) return
    await saveReportFilter({ id: currentFilterId.value, filterName: value.trim(), filterConfig: buildFilterConfigJson() })
    proxy.$modal.msgSuccess('筛选方案已更新')
    currentFilterSchemeName.value = value.trim()
    await loadFilters()
    return
  }
  // ③ 无方案：与「另存为」一致，新建全局方案
  await saveAsNewFilterScheme()
  } finally {
    filterSaving.value = false
  }
}

/* 另存为：将当前筛选配置保存为一个新的全局方案（所有模板共享） */
async function saveAsNewFilterScheme() {
  if (!selectedFilterKeys.value.length) { proxy.$modal.msgWarning('请先启用筛选条件'); return }
  filterSaving.value = true
  try {
    const { value } = await ElMessageBox.prompt(
      '将当前筛选配置保存为新的全局方案（所有模板共享）：',
      '另存为筛选方案',
      { confirmButtonText: '保存方案', cancelButtonText: '取消', inputPlaceholder: '请输入方案名称，如：未结算项目' }
    )
    if (!value || !value.trim()) return
    const name = value.trim()
    await saveReportFilter({ filterName: name, filterConfig: buildFilterConfigJson() })
    proxy.$modal.msgSuccess('方案已保存：' + name)
    await loadFilters()
    const match = filterSchemes.value.find(s => s.filterName === name)
    currentFilterId.value = match ? match.id : null
    currentFilterSchemeName.value = name
  } finally {
    filterSaving.value = false
  }
}

/* 删除筛选方案：仅创建者可删（后端亦校验 create_by），删除后保留当前筛选值、解除方案绑定 */
async function handleDeleteFilter() {
  const scheme = currentScheme.value
  if (!scheme) return
  try {
    await proxy.$modal.confirm('确定删除筛选方案「' + scheme.filterName + '」吗？删除后不可恢复。')
  } catch {
    return
  }
  // 用下拉选项遮罩反馈；loadFilters 在成功分支内执行，由本函数 finally 统一复位
  optionsLoading.value = true
  try {
    await delReportFilter(scheme.id)
    proxy.$modal.msgSuccess('筛选方案已删除')
    await loadFilters()
    currentFilterId.value = null
    currentFilterSchemeName.value = ''
  } finally {
    optionsLoading.value = false
  }
}

/* 重命名筛选方案：仅创建者可重命名（后端亦校验 create_by），只改名字、不动筛选配置 */
async function handleRenameFilter() {
  const scheme = currentScheme.value
  if (!scheme) return
  let name = ''
  try {
    const { value } = await ElMessageBox.prompt(
      '重命名方案「' + scheme.filterName + '」，仅修改名称，不影响已保存的筛选条件：',
      '重命名筛选方案',
      { confirmButtonText: '重命名', cancelButtonText: '取消', inputValue: scheme.filterName }
    )
    name = (value || '').trim()
  } catch {
    return
  }
  if (!name) { proxy.$modal.msgWarning('方案名称不能为空'); return }
  optionsLoading.value = true
  try {
    await renameReportFilter(scheme.id, name)
    proxy.$modal.msgSuccess('方案已重命名')
    currentFilterSchemeName.value = name
    await loadFilters()
  } finally {
    optionsLoading.value = false
  }
}

/* ═══════════ 筛选设置弹窗 ═══════════ */
function openFilterDialog() {
  filterDraft.value = [...selectedFilterKeys.value]
  filterDialogVisible.value = true
}

function toggleDraftField(key, checked) {
  if (checked) {
    if (!filterDraft.value.includes(key)) filterDraft.value.push(key)
  } else {
    filterDraft.value = filterDraft.value.filter(k => k !== key)
    orFilterKeys.value = orFilterKeys.value.filter(k => k !== key)
  }
}

function moveDraft(idx, dir) {
  const j = idx + dir
  if (j < 0 || j >= filterDraft.value.length) return
  const arr = filterDraft.value
  const tmp = arr[idx]; arr[idx] = arr[j]; arr[j] = tmp
}

function removeDraft(idx) {
  const [k] = filterDraft.value.splice(idx, 1)
  if (k) orFilterKeys.value = orFilterKeys.value.filter(x => x !== k)
}

function confirmFilterDialog() {
  selectedFilterKeys.value = [...filterDraft.value]
  // 「或」标记只保留仍在启用列表里的
  orFilterKeys.value = orFilterKeys.value.filter(k => selectedFilterKeys.value.includes(k))
  filterDialogVisible.value = false
  doPreview()
}

/* ═══════════ 字段设计器 ═══════════ */
function openDesigner() {
  if (!currentTemplateId.value) { proxy.$modal.msgWarning('请先选择模板'); return }
  const tpl = currentTemplate.value
  if (!tpl) return
  const isBuiltin = tpl.templateType === 'builtin'
  designerIsBuiltin.value = isBuiltin
  designerBaseId.value = isBuiltin ? tpl.id : (tpl.sourceTemplateId || null)
  designerSourceName.value = isBuiltin ? tpl.templateName : (builtinTemplates.value.find(t => t.id === tpl.sourceTemplateId)?.templateName || '未知')
  designerName.value = isBuiltin ? tpl.templateName + '（自定义版）' : tpl.templateName
  designerHasSummary.value = tpl.hasSummaryRow === 'Y'
  // 已选 = 模板现有字段（按模板顺序），未选 = 其余字段池（按池顺序）
  const list = []
  const seen = new Set()
  ;(tpl.fieldList || []).forEach(f => {
    const meta = fieldPoolMeta(f.fieldKey)
    list.push({
      key: f.fieldKey,
      label: meta ? meta.label : (f.fieldLabel || f.fieldKey),
      source: meta ? meta.source : (f.fieldSource || 'subject'),
      group: meta ? meta.group : '其他',
      type: meta ? meta.type : 'string',
      width: f.width || 14,
      headerGroup: f.headerGroup || '',
      checked: true
    })
    seen.add(f.fieldKey)
  })
  fieldPool.value.forEach(meta => {
    if (seen.has(meta.key)) return
    list.push({ key: meta.key, label: meta.label, source: meta.source, group: meta.group, type: meta.type, width: 14, checked: false })
  })
  designerList.value = list
  designerSearch.value = ''
  Object.keys(designerCollapsed).forEach(k => delete designerCollapsed[k])
  designerVisible.value = true
}

function designerChecked(key) {
  return designerList.value.find(f => f.key === key)?.checked || false
}

function toggleDesignerField(key, checked) {
  const f = designerList.value.find(x => x.key === key)
  if (f) f.checked = checked
}

function moveDesigner(idx, dir) {
  const selected = designerSelected.value
  const j = idx + dir
  if (j < 0 || j >= selected.length) return
  const arr = designerList.value
  const a = selected[idx]
  const b = selected[j]
  const ia = arr.indexOf(a)
  const ib = arr.indexOf(b)
  const tmp = arr[ia]; arr[ia] = arr[ib]; arr[ib] = tmp
}

function removeDesigner(idx) {
  const f = designerSelected.value[idx]
  if (f) f.checked = false
}

/* 拖拽排序（原生 HTML5 drag & drop，无需额外依赖） */
function designerDragStart(idx) {
  designerDragIdx.value = idx
}
function designerDrop(idx) {
  const from = designerDragIdx.value
  designerDragIdx.value = -1
  if (from < 0 || from === idx) return
  const selected = designerSelected.value
  if (idx < 0 || idx >= selected.length) return
  const arr = designerList.value
  const a = selected[from]
  const b = selected[idx]
  const ia = arr.indexOf(a)
  const ib = arr.indexOf(b)
  if (ia < 0 || ib < 0) return
  const tmp = arr[ia]; arr[ia] = arr[ib]; arr[ib] = tmp
}

/* 恢复来源模板的默认列配置（一键还原） */
function resetDesigner() {
  const tpl = currentTemplate.value
  if (!tpl) return
  const srcTpl = tpl.templateType === 'builtin'
    ? tpl
    : builtinTemplates.value.find(t => t.id === tpl.sourceTemplateId)
  if (!srcTpl || !srcTpl.fieldList?.length) {
    proxy.$modal.msgWarning('来源模板没有可用字段')
    return
  }
  const ordered = []
  const seen = new Set()
  srcTpl.fieldList.forEach(f => {
    const meta = designerList.value.find(x => x.key === f.fieldKey)
    if (meta) {
      meta.checked = true
      meta.label = fieldPoolMeta(f.fieldKey)?.label || f.fieldLabel || f.fieldKey
      meta.width = f.width || 14
      ordered.push(meta)
      seen.add(f.fieldKey)
    }
  })
  designerList.value.forEach(f => {
    if (!seen.has(f.key)) f.checked = false
  })
  const rest = designerList.value.filter(f => !ordered.includes(f))
  designerList.value = [...ordered, ...rest]
  proxy.$modal.msgSuccess('已恢复为来源模板的默认列')
}

/* ============== 分组操作 ============== */

/* 分组列表：从 designerSelected 中按首次出现顺序汇总分组名 */
const designerGroupList = computed(() => {
  const map = new Map()
  designerSelected.value.forEach(f => {
    const g = f.headerGroup || ''
    if (!map.has(g)) map.set(g, [])
    map.get(g).push(f)
  })
  return Array.from(map.entries()).map(([name, fields]) => ({ name, fields }))
})

/* 切换设计器分组折叠（注意：不与字段库 toggleGroupCollapse 重名） */
function toggleDesignerGroupCollapse(groupName) {
  designerGroupCollapsed[groupName] = !designerGroupCollapsed[groupName]
}

/* 新建分组：默认将所有未分组字段归入，也可传入指定 keys */
async function createNewGroup(selectedKeys = null) {
  const msg = (selectedKeys && selectedKeys.length)
    ? '将选中的 ' + selectedKeys.length + ' 个字段归入新分组，请输入分组名称：'
    : '新建分组，请输入分组名称（分组内的未分组字段将自动归入）：';
  try {
    const { value } = await proxy.$modal.prompt(msg, '新建分组',{ confirmButtonText: '创建', cancelButtonText: '取消' });
    if (!value || !value.trim()) return;
    const name = value.trim();
    const keysToMove = new Set( (selectedKeys && selectedKeys.length) ? selectedKeys : designerSelected.value.filter(f => !f.headerGroup).map(f => f.key) );
    designerSelected.value.forEach(f => { if (keysToMove.has(f.key)) f.headerGroup = name; });
    designerGroupCollapsed[name] = false;
    proxy.$modal.msgSuccess('分组已创建');
  } catch (e) { /* 取消 */ }
}

/* 解散分组：组内字段变为一级表头 */
function disbandGroup(groupName) {
  if (!groupName) return;
  designerSelected.value.forEach(f => {
    if ((f.headerGroup || '') === groupName) f.headerGroup = '';
  });
  delete designerGroupCollapsed[groupName];
  proxy.$modal.msgSuccess('分组已解散，字段提升为一级表头');
}

/* 进入重命名模式 */
function startRenameGroup(groupName) {
  designerRenamingGroup.value = groupName;
  designerRenameInput.value = groupName;
  setTimeout(() => {
    const el = document.querySelector('.col-group-rename-input input, .col-group-rename-input');
    if (el) { el.focus && el.focus(); if (el.select) el.select(); }
  }, 60);
}

/* 完成重命名 */
function finishRenameGroup(groupName) {
  const newName = designerRenameInput.value.trim();
  if (!newName) { designerRenamingGroup.value = ''; return; }
  if (newName === groupName) { designerRenamingGroup.value = ''; return; }
  const otherGroups = designerGroupList.value.filter(x => x.name && x.name !== groupName).map(x => x.name);
  if (otherGroups.includes(newName)) { proxy.$modal.msgError('分组名称已存在'); return; }
  designerSelected.value.forEach(f => {
    if ((f.headerGroup || '') === groupName) f.headerGroup = newName;
  });
  designerGroupCollapsed[newName] = designerGroupCollapsed[groupName];
  delete designerGroupCollapsed[groupName];
  designerRenamingGroup.value = '';
  proxy.$modal.msgSuccess('分组已重命名');
}

/* 跨分组拖拽：拖放到目标分组 */
function dropToGroup(groupName) {
  const fromIdx = designerDragIdx.value;
  designerDragIdx.value = -1;
  designerSelectedGroup.value = '';
  if (fromIdx < 0) return;
  const f = designerSelected.value[fromIdx];
  if (!f) return;
  const newGroup = groupName || '';
  if ((f.headerGroup || '') === newGroup) return;
  f.headerGroup = newGroup;
}

/* 分组拖放高亮 */
function onGroupDragEnter(name) { designerSelectedGroup.value = name; }
function onGroupDragLeave() { designerSelectedGroup.value = ''; }

/* 将单个字段提升为一级表头（快捷操作） */
function promoteToTop(idx) {
  const f = designerSelected.value[idx];
  if (f && f.headerGroup) { f.headerGroup = ''; proxy.$modal.msgSuccess('已提升为一级表头'); }
}

/* 将单个字段归入现有分组（用对话框选择序号） */
async function moveFieldToGroup(idx) {
  const f = designerSelected.value[idx];
  if (!f) return;
  const existing = designerGroupList.value.filter(x => x.name && x.name !== (f.headerGroup || '')).map(x => x.name);
  if (!existing.length) { createNewGroup([f.key]); return; }
  const lf = String.fromCharCode(10);
  const options = existing.map((n, i) => (i + 1) + '. ' + n).join(lf);
  try {
    const { value } = await proxy.$modal.prompt(
      '请选择要归入的分组（输入序号）：' + lf + options + lf + lf + '（留空或点取消则创建新分组）',
      '移动字段到分组',
      { confirmButtonText: '确定', cancelButtonText: '取消', inputPlaceholder: '输入 1-' + existing.length }
    );
    if (!value) { createNewGroup([f.key]); return; }
    const n = parseInt(value, 10);
    if (Number.isNaN(n) || n < 1 || n > existing.length) { proxy.$modal.msgError('序号无效'); return; }
    f.headerGroup = existing[n - 1];
    proxy.$modal.msgSuccess('已移动到分组「' + existing[n - 1] + '」');
  } catch (e) { /* 取消 */ }
}

async function saveDesigner() {
  if (!designerName.value.trim()) { proxy.$modal.msgError('请填写模板名称'); return }
  const selected = designerSelected.value
  if (!selected.length) { proxy.$modal.msgError('请至少勾选一个导出字段'); return }
  designerSaving.value = true
  try {
    const payload = {
      templateType: 'custom',
      subjectTable: 'proj_project',
      sourceTemplateId: designerBaseId.value || null,
      templateName: designerName.value.trim(),
      hasSummaryRow: designerHasSummary.value ? 'Y' : 'N',
      fieldList: selected.map((f, i) => ({
        fieldKey: f.key,
        fieldLabel: f.label,
        fieldSource: f.source,
        width: f.width || 14,
        headerGroup: f.headerGroup || null,
        sortOrder: i + 1
      }))
    }
    if (!designerIsBuiltin.value && currentTemplateId.value) payload.id = currentTemplateId.value
    const res = await saveReportTemplate(payload)
    const id = res?.data
    proxy.$modal.msgSuccess(designerIsBuiltin.value ? '自定义模板已创建' : '模板已更新')
    designerVisible.value = false
    await loadTemplates()
    currentTemplateId.value = id
    await onTemplateChange()
  } finally {
    designerSaving.value = false
  }
}

/* 直接导出（不保存模板） */
async function exportDesignerDirect() {
  const selected = designerSelected.value
  if (!selected.length) { proxy.$modal.msgError('请至少勾选一个导出字段'); return }
  designerExporting.value = true
  try {
    const tplName = designerName.value.trim() || '临时导出'
    const payload = {
      template: {
        templateType: 'custom',
        subjectTable: 'proj_project',
        sourceTemplateId: designerBaseId.value || null,
        templateName: tplName,
        hasSummaryRow: designerHasSummary.value ? 'Y' : 'N',
        fieldList: selected.map((f, i) => ({
          fieldKey: f.key,
          fieldLabel: f.label,
          fieldSource: f.source,
          width: f.width || 14,
          headerGroup: f.headerGroup || null,
          sortOrder: i + 1
        }))
      },
      filter: buildBackendFilter(true)
    }
    const res = await exportReportByConfig(payload)
    const blob = res.data
    if (blob.type && blob.type.includes('application/json')) {
      const text = await blob.text()
      let msg = '导出失败'
      try { msg = JSON.parse(text).msg || msg } catch (e) { /* ignore */ }
      proxy.$modal.msgError(msg)
      return
    }
    const time = formatStamp()
    saveAs(new Blob([blob]), parseExportFileName(res, `${tplName}_${time}.xlsx`))
    proxy.$modal.msgSuccess('导出成功')
    designerVisible.value = false
    loadLogs()
  } catch (e) {
    proxy.$modal.msgError('导出失败，请稍后重试')
  } finally {
    designerExporting.value = false
  }
}

async function handleDeleteTemplate() {
  if (!currentTemplateId.value) return
  try {
    await proxy.$modal.confirm(`确定删除自定义模板「${currentTemplate.value?.templateName}」吗？`)
  } catch {
    return
  }
  optionsLoading.value = true
  try {
    await delReportTemplate(currentTemplateId.value)
    proxy.$modal.msgSuccess('模板已删除')
    currentTemplateId.value = null
    currentTemplate.value = null
    previewRows.value = []
    previewTotal.value = 0
    await loadTemplates()
    if (builtinTemplates.value.length) {
      currentTemplateId.value = builtinTemplates.value[0].id
      await onTemplateChange()
    }
  } finally {
    optionsLoading.value = false
  }
}

/* ═══════════ 导出（勾选确认 + 可选上报） ═══════════ */
// 从响应头 Content-Disposition 解析后端文件名（UTF-8'' 编码），解析失败回退
function parseExportFileName(res, fallback) {
  const cd = res?.headers?.['content-disposition'] || ''
  const m = cd.match(/filename\*=UTF-8''([^;]+)/i)
  if (m) {
    try { return decodeURIComponent(m[1].replace(/\+/g, '%20')) } catch (e) { /* ignore */ }
  }
  const m2 = cd.match(/filename="?([^";]+)"?/i)
  if (m2) return m2[1]
  return fallback
}

/* 打开导出弹窗：提示勾选条数（上报与否由工具栏「上报记录」复选框决定） */
function openExportDialog() {
  if (!currentTemplateId.value) { proxy.$modal.msgWarning('请先选择报表模板'); return }
  if (!previewRows.value.length) { proxy.$modal.msgWarning('当前没有可导出的记录，请先调整筛选条件'); return }
  exportDialogVisible.value = true
}

/* 确认导出：工具栏勾选「上报记录」且为 zdyw 模板且当月未上报时，导出文件并同时上报 */
async function confirmExport() {
  if (!currentTemplateId.value) return
  if (!checkedCount.value) { proxy.$modal.msgWarning('请至少勾选一条记录'); return }
  const wantSubmit = submitAsReport.value && isZdywTemplate.value && !monthSubmitted.value
  const ok = await doExport(wantSubmit)
  if (ok && wantSubmit) await doSubmitReport()
}

/* 导出文件：excludedCodes 传跨页排除集，命中全集减去排除集；asReport=true 表示本次导出同时上报（填充未上报行上报时间，且成功提示由上报结果合并给出） */
async function doExport(asReport = false) {
  const tpl = currentTemplate.value
  const suffix = tpl?.templateType === 'custom'
    ? '.xlsx'
    : ((tpl?.templateFile || '').toLowerCase().endsWith('.xls') ? '.xls' : '.xlsx')
  const fallback = `${tpl?.templateName || '报表'}_${formatStamp()}_${suffix}`
  exporting.value = true
  try {
    const res = await exportReport({
      templateId: currentTemplateId.value,
      filter: buildBackendFilter(true),
      excludedCodes: [...excludedCodes.value],
      mergeUnitCells: mergeUnitCells.value,
      // 本次导出同时上报：未上报行的「上报时间」列按报表年月填充（与预览一致）
      fillSubmitMonth: asReport
    })
    saveMergeUnit(currentTemplateId.value, mergeUnitCells.value)
    const blob = res.data
    if (blob.type && blob.type.includes('application/json')) {
      const text = await blob.text()
      let msg = '导出失败'
      try { msg = JSON.parse(text).msg || msg } catch (e) { /* ignore */ }
      proxy.$modal.msgError(msg)
      return false
    }
    saveAs(new Blob([blob]), parseExportFileName(res, fallback))
    if (!asReport) proxy.$modal.msgSuccess(`导出成功：${checkedCount.value} 条`)
    exportDialogVisible.value = false
    loadLogs()
    return true
  } catch (e) {
    proxy.$modal.msgError('导出失败，请稍后重试')
    return false
  } finally {
    exporting.value = false
  }
}

/* 上报落库：快照留档 + 记录级上报时间（UNIQUE 锁定，已上报跳过）；与本次导出文件内容一致 */
async function doSubmitReport() {
  submitting.value = true
  try {
    const res = await submitReport({
      templateId: currentTemplateId.value,
      filter: buildBackendFilter(true),
      excludedCodes: [...excludedCodes.value],
      remark: null
    })
    const d = res?.data || {}
    exportDialogVisible.value = false
    const newCount = d.newCount ?? 0
    const skippedCount = d.skippedCount ?? 0
    let tip = `导出成功：新上报 ${newCount} 条`
    if (skippedCount) tip += `，已上报 ${skippedCount} 条跳过（时间锁定不变）`
    tip += `（批次 ${d.batchNo || ''}）`
    proxy.$modal.msgSuccess(tip)
    // 上报后刷新预览（更新已上报标记 + 当月上报状态置灰复选框）
    doPreview()
  } catch (e) {
    // 错误已由拦截器提示
  } finally {
    submitting.value = false
  }
}

/* ═══════════ 导出历史 ═══════════ */
function openLogDialog() {
  logDialogVisible.value = true
  loadLogs()
}

async function loadLogs() {
  logLoading.value = true
  try {
    const res = await listReportLog({})
    logList.value = (res?.data || []).slice(0, 100)
  } finally {
    logLoading.value = false
  }
}

async function handleReExport(row) {
  const inst = ElLoading.service({ text: '正在导出，请稍候', background: 'rgba(0,0,0,0.7)' })
  try {
    const res = await reExportReport(row.id)
    const blob = res.data
    if (blob.type && blob.type.includes('application/json')) {
      const text = await blob.text()
      let msg = '重导失败'
      try { msg = JSON.parse(text).msg || msg } catch (e) { /* ignore */ }
      proxy.$modal.msgError(msg)
      return
    }
    saveAs(new Blob([blob]), row.fileName || parseExportFileName(res, `export_${Date.now()}.xlsx`))
    proxy.$modal.msgSuccess('已按原模板与原筛选重新导出')
  } catch (e) {
    proxy.$modal.msgError('重导失败，请稍后重试')
  } finally {
    inst.close()
  }
}

async function handleDeleteLog(row) {
  try {
    await proxy.$modal.confirm(`确定删除该导出记录（${row.fileName}）吗？`)
  } catch {
    return
  }
  // 用导出历史表格遮罩反馈；成功后 loadLogs 自行接管 logLoading
  logLoading.value = true
  try {
    await delReportLog(row.id)
    proxy.$modal.msgSuccess('记录已删除')
  } catch (e) {
    logLoading.value = false
    return
  }
  await loadLogs()
}

/* ═══════════ 上报记录 ═══════════ */
function openSubmitDialog() {
  submitDialogVisible.value = true
  submitTab.value = 'batch'
  submitLogQuery.projectCode = ''
  submitLogQuery.pageNum = 1
  loadSubmitBatches()
}

async function loadSubmitBatches() {
  submitLoading.value = true
  try {
    const res = await listSubmitBatch({})
    submitBatches.value = res?.rows || res?.data || []
  } finally {
    submitLoading.value = false
  }
}

/* 页签切换：切到「按记录」才请求，避免打开弹窗时多打一次接口 */
function handleSubmitTabChange(name) {
  if (name === 'log') loadSubmitLogs()
}

/* 按记录列表（含历史导入补录行：batchId 为空，不出现在批次里） */
async function loadSubmitLogs() {
  submitLogLoading.value = true
  try {
    const res = await listSubmitLog(submitLogQuery)
    submitLogs.value = res?.rows || []
    submitLogTotal.value = res?.total ?? submitLogs.value.length
  } finally {
    submitLogLoading.value = false
  }
}

/* 按工程编号查询（回到第一页） */
function handleSearchSubmitLog() {
  submitLogQuery.pageNum = 1
  loadSubmitLogs()
}

/* 修改历史上报时间：只对历史导入补录行开放（真实上报行的按钮不渲染，后端同样只认 batch_id 为空的行） */
function handleEditLogTime(row) {
  logTimeForm.id = row.id
  logTimeForm.projectCode = row.projectCode
  logTimeForm.submitTime = row.submitTime ? (proxy.parseTime(row.submitTime, '{y}-{m}-{d}') || '') : ''
  logTimeVisible.value = true
}

/* 保存历史补录的上报时间 */
async function handleSaveLogTime() {
  if (!logTimeForm.submitTime) {
    proxy.$modal.msgWarning('请选择上报时间')
    return
  }
  logTimeSaving.value = true
  try {
    await updateSubmitLogTime(logTimeForm.id, logTimeForm.submitTime)
    proxy.$modal.msgSuccess('上报时间已修改')
    logTimeVisible.value = false
    await loadSubmitLogs()
  } catch (e) {
    // 错误提示由 request 拦截器统一弹出，此处只需复位按钮
  } finally {
    logTimeSaving.value = false
  }
}

/* 下载批次快照（上报当时的报表文件） */
async function handleDownloadSnapshot(row) {
  const inst = ElLoading.service({ text: '正在下载快照，请稍候', background: 'rgba(0,0,0,0.7)' })
  try {
    const res = await downloadSnapshot(row.id)
    const blob = res.data
    if (blob.type && blob.type.includes('application/json')) {
      const text = await blob.text()
      let msg = '快照下载失败'
      try { msg = JSON.parse(text).msg || msg } catch (e) { /* ignore */ }
      proxy.$modal.msgError(msg)
      return
    }
    const fallback = row.snapshotFile ? String(row.snapshotFile).split(/[\\/]/).pop() : `快照_${row.batchNo || row.id}.xls`
    saveAs(new Blob([blob]), parseExportFileName(res, fallback))
  } catch (e) {
    proxy.$modal.msgError('快照下载失败，请稍后重试')
  } finally {
    inst.close()
  }
}

/* 批次详情（含批次内上报记录） */
async function handleViewSubmitDetail(row) {
  submitDetailVisible.value = true
  submitDetail.value = null
  submitDetailLoading.value = true
  try {
    const res = await getSubmitBatch(row.id)
    submitDetail.value = res?.data || null
  } finally {
    submitDetailLoading.value = false
  }
}

/* 删除上报批次（仅管理员；批次内上报记录一并删除）
   ⚠️ 删除不等于可重新上报：唯一索引 uk_submit_log_code 为整表唯一（不含 del_flag 谓词），
   软删后工程编号仍占位，重报会被 on conflict do nothing 静默跳过
   —— 「一个定线项目只允许上报一次」由库层强制。 */
async function handleDeleteSubmitBatch(row) {
  try {
    await proxy.$modal.confirm(
      `确定删除上报批次「${row.batchNo}」吗？\n批次内 ${row.projectCount ?? ''} 条上报记录将一并删除。\n注意：删除后这些工程编号仍不可重新上报（一个定线项目只允许上报一次）。`
    )
  } catch {
    return
  }
  // 用上报记录表格遮罩反馈；成功后 loadSubmitBatches 自行接管 submitLoading
  submitLoading.value = true
  try {
    await delSubmitBatch(row.id)
    proxy.$modal.msgSuccess('批次已删除')
  } catch (e) {
    submitLoading.value = false
    return
  }
  await loadSubmitBatches()
}

/* 删除单条上报记录（仅管理员；仅真实上报行有该入口，历史导入补录行走「修改时间」）
   ⚠️ 删除不等于可重新上报：工程编号仍被唯一索引占位，重报会被静默跳过。 */
async function handleDeleteSubmitLog(row) {
  try {
    await proxy.$modal.confirm(
      `确定删除工程「${row.projectCode}」的上报记录吗？\n注意：删除后该工程编号仍不可重新上报（一个定线项目只允许上报一次）。`
    )
  } catch {
    return
  }
  // 两个入口共用本函数（批次详情弹窗 / 上报记录弹窗「按记录」页签）→ 各用所在表格的遮罩
  const inLogTab = submitTab.value === 'log'
  const mask = inLogTab ? submitLogLoading : submitDetailLoading
  mask.value = true
  try {
    await delSubmitLog(row.id)
    proxy.$modal.msgSuccess('记录已删除')
    if (inLogTab) {
      await loadSubmitLogs()
    } else if (submitDetail.value?.id) {
      // 刷新当前批次详情
      const res = await getSubmitBatch(submitDetail.value.id)
      submitDetail.value = res?.data || null
    }
  } finally {
    mask.value = false
  }
}

/* ═══════════ 工具函数 ═══════════ */
function formatCell(v) {
  if (v === null || v === undefined || v === '') return ''
  if (typeof v === 'number') {
    if (v > 1e11) return formatDate(new Date(v))
    return Number(v).toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  }
  const s = String(v)
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  return s
}

function formatDate(d) {
  const pad = n => (n < 10 ? '0' + n : '' + n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function formatStamp() {
  const d = new Date()
  const pad = n => (n < 10 ? '0' + n : '' + n)
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
}

function isNumberFieldKey(fieldKey) {
  return fieldPoolMeta(fieldKey)?.type === 'number'
}

/* 多行文本字段（模板4 项目工作量按类别换行）：关闭单行省略，启用 pre-line 换行 */
function isMultilineField(fieldKey) {
  return fieldKey === 'workloadDesc'
}

/* ═══ 委托单位列合并（预览与导出一致）：按 clientUnit 连续相同值纵向合并，空值不合并 ═══ */
const clientUnitLeaf = computed(() => {
  function find(nodes) {
    for (const n of nodes || []) {
      if (n.isGroup) {
        const f = find(n.children)
        if (f) return f
      } else if (n.fieldKey === 'clientUnit') {
        return n
      }
    }
    return null
  }
  return find(headerTree.value)
})

const unitMergeSpans = computed(() => {
  const leaf = clientUnitLeaf.value
  const rows = previewRows.value
  const spans = {}
  if (!leaf || !rows.length) return spans
  const col = leaf.colIndex
  let i = 0
  while (i < rows.length) {
    let j = i
    const v = rows[i]['c' + col]
    while (j + 1 < rows.length && rows[j + 1]['c' + col] === v) j++
    if (v !== null && v !== undefined && v !== '' && j > i) {
      for (let k = i; k <= j; k++) {
        spans[k] = k === i ? { rowspan: j - i + 1, colspan: 1 } : { rowspan: 0, colspan: 0 }
      }
    }
    i = j + 1
  }
  return spans
})

/* 拆行模板（模板4/7）：「到账金额 / 到账时间」两列不合并，其余列同项目跨行合并 */
const paySplitSkipCols = computed(() => {
  const skip = new Set()
  const walk = (ns) => (ns || []).forEach(n => {
    if (n.isGroup) walk(n.children)
    else if (n.fieldKey === 'receivedAmount' || n.fieldKey === 'lastPayTime') skip.add(n.colIndex)
  })
  walk(headerTree.value)
  return skip
})

/* el-table span-method：拆行模板合并同项目其它列；单位合并模板仅合并委托单位列 */
function previewSpanMethod({ column, rowIndex }) {
  const row = previewRows.value[rowIndex]
  // 1) 到账拆行（模板4/7）：同项目连续多行，除「到账金额/到账时间」外全部跨行合并
  if (row && row.__grpSize > 1) {
    const prop = column && column.property
    const isSkip = typeof prop === 'string' && prop.startsWith('c')
      && paySplitSkipCols.value.has(Number(prop.slice(1)))
    if (!isSkip) {
      return row.__grpHead ? { rowspan: row.__grpSize, colspan: 1 } : { rowspan: 0, colspan: 0 }
    }
    return
  }
  // 2) 单位合并模板（原逻辑）：仅委托单位列合并
  if (!mergeUnitCells.value) return
  const leaf = clientUnitLeaf.value
  if (!leaf) return
  if (column.property !== 'c' + leaf.colIndex) return
  return unitMergeSpans.value[rowIndex]
}

/* 表头叶子节点最小列宽：Excel 列宽(字符) → 预览 px（窄列保底） */
function leafWidth(leaf) {
  const w = leaf.width || 14
  return Math.max(90, Math.min(w * 9, 320))
}
</script>

<style scoped lang="scss">
.report-workbench {
  .toolbar-card {
    margin-bottom: 12px;
  }
  .toolbar-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    .toolbar-group {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .t-label {
      font-size: 13px;
      color: var(--el-text-color-secondary);
      white-space: nowrap;
    }
    .toolbar-right {
      margin-left: auto;
      display: flex;
      gap: 8px;
    }
  }

  /* 筛选条件区 */
  .filter-area {
    margin-top: 14px;
    border-top: 1px dashed var(--el-border-color);
    padding-top: 10px;
    .filter-head {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
      .filter-title { font-weight: 600; font-size: 13px; }
      .filter-scheme { font-size: 12px; color: var(--el-color-primary); }
    }
    .filter-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
      gap: 8px 12px;
      .filter-item {
        display: flex;
        align-items: center;
        gap: 6px;
        .filter-label {
          font-size: 12px;
          color: var(--el-text-color-secondary);
          white-space: nowrap;
          min-width: 60px;
          text-align: right;
          /* 「或」标记：该条件与其它标「或」的条件取并集 */
          .or-tag {
            display: inline-block;
            margin-left: 3px;
            padding: 0 4px;
            font-size: 11px;
            font-style: normal;
            line-height: 15px;
            color: var(--el-color-warning);
            background: var(--el-color-warning-light-9);
            border: 1px solid var(--el-color-warning-light-5);
            border-radius: 3px;
            vertical-align: middle;
          }
        }
        .range-pair {
          display: flex;
          align-items: center;
          gap: 4px;
          flex: 1;
          .range-sep { color: var(--el-text-color-placeholder); font-size: 12px; }
        }
      }
    }
  }
  .filter-empty {
    margin-top: 8px;
    border-top: 1px dashed var(--el-border-color);
    padding-top: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--el-text-color-placeholder);
    font-size: 13px;
  }

  /* 预览区 */
  .preview-card {
    .preview-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
      .preview-info {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        .preview-title { font-size: 15px; font-weight: 600; }
        .preview-limit { font-size: 12px; color: var(--el-text-color-secondary); }
      }
    }
    .col-preview {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-bottom: 10px;
      .col-group {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px 6px;
        border: 1px dashed var(--el-color-primary);
        border-radius: 4px;
        background: var(--el-color-primary-light-9);
        .group-name {
          font-size: 12px;
          font-weight: 600;
          color: var(--el-color-primary);
          white-space: nowrap;
        }
        .group-chips {
          display: inline-flex;
          flex-wrap: wrap;
          gap: 4px;
        }
      }
      .col-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 8px;
        font-size: 12px;
        border: 1px solid var(--el-border-color);
        border-radius: 4px;
        background: var(--el-fill-color-light);
        color: var(--el-text-color-regular);
        .col-order {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 16px;
          height: 16px;
          border-radius: 8px;
          background: var(--el-color-primary);
          color: #fff;
          font-size: 11px;
          padding: 0 4px;
        }
      }
    }
    .cell-number {
      font-variant-numeric: tabular-nums;
      color: var(--el-text-color-regular);
    }
    /* 多行文本（模板4 项目工作量）：按 \n 换行显示 */
    .cell-preline {
      white-space: pre-line;
      word-break: break-all;
      line-height: 1.4;
    }
  }
}

  /* 弹窗公共布局（筛选设置弹窗） */
  .filter-config-body {
    display: flex;
    gap: 12px;
    height: 420px;
    .config-panel {
      flex: 1;
      border: 1px solid var(--el-border-color);
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      .panel-title {
        padding: 8px 12px;
        font-size: 13px;
        font-weight: 600;
        background: var(--el-fill-color-light);
        border-bottom: 1px solid var(--el-border-color);
      }
      .panel-scroll {
        flex: 1;
        overflow-y: auto;
        padding: 8px 12px;
        .group-name {
          font-size: 12px;
          font-weight: 600;
          color: var(--el-color-primary);
          margin: 8px 0 4px;
          &:first-child { margin-top: 0; }
        }
        .field-checkbox {
          display: flex;
          align-items: center;
          margin: 0 0 2px;
          width: 100%;
          :deep(.el-checkbox__label) { font-size: 12px; }
        }
        .panel-empty {
          color: var(--el-text-color-placeholder);
          font-size: 12px;
          text-align: center;
          padding: 30px 0;
        }
        .order-row {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 0;
          border-bottom: 1px dashed var(--el-border-color-lighter);
          &:last-child { border-bottom: none; }
          .order-label {
            flex: 1;
            font-size: 13px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          .col-label-input { flex: 1; }
          .or-check {
            margin-right: 0;
            height: auto;
            :deep(.el-checkbox__label) { font-size: 12px; padding-left: 4px; }
          }
        }
      }
    }
  }

  /* ═══════════ 字段设计器（所见即所得） ═══════════ */
  .designer-head {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 12px;
    flex-wrap: wrap;
    .designer-name { display: flex; align-items: center; gap: 8px; }
    .designer-meta {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-left: auto;
      .meta-source {
        font-size: 12px;
        color: var(--el-text-color-secondary);
      }
      .summary-switch {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        color: var(--el-text-color-regular);
      }
    }
  }

  .designer-body {
    display: flex;
    gap: 12px;
    flex: 1;          /* 自适应撑满 body 剩余空间（原 height:420px 写死） */
    min-height: 0;    /* flex 子项必须设 min-height:0 才能正确收缩/滚动 */

    /* 左：字段库 */
    .designer-pool {
      width: 300px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      .pool-search {
        padding-bottom: 8px;
      }
      .pool-legend {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 0 4px 8px;
        font-size: 11px;
        color: var(--el-text-color-secondary);
        border-bottom: 1px solid var(--el-border-color-lighter);
        margin-bottom: 8px;
        .legend-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          border-radius: 50%;
          margin-right: 2px;
        }
      }
      .pool-scroll {
        flex: 1;
        overflow-y: auto;
        padding-right: 4px;
        .pool-group-card {
          background: #fff;
          border: 1px solid var(--el-border-color);
          border-radius: 8px;
          margin-bottom: 10px;
          overflow: hidden;
          .pool-group-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 8px 10px;
            background: var(--el-fill-color-light);
            cursor: pointer;
            user-select: none;
            .pool-group-left {
              display: flex;
              align-items: center;
              gap: 6px;
              .pool-group-arrow {
                font-size: 12px;
                color: var(--el-text-color-placeholder);
                transition: transform 0.15s;
                &.is-open { transform: rotate(90deg); }
              }
              .pool-group-name {
                font-size: 13px;
                font-weight: 600;
                color: var(--el-text-color-primary);
              }
            }
            .pool-group-right {
              display: flex;
              align-items: center;
              gap: 8px;
              .pool-group-count {
                font-size: 11px;
                color: var(--el-text-color-secondary);
                background: #fff;
                border: 1px solid var(--el-border-color-lighter);
                border-radius: 10px;
                padding: 0 8px;
                line-height: 18px;
                &.is-full { background: var(--el-color-success-light-9); color: var(--el-color-success); border-color: var(--el-color-success-light-5); }
              }
              .group-quick-btn {
                font-size: 11px;
                padding: 0;
                height: auto;
              }
            }
          }
          .pool-group-body {
            padding: 6px 8px 8px;
            .pool-field {
              display: flex;
              align-items: center;
              gap: 6px;
              padding: 6px 8px;
              border-radius: 4px;
              cursor: pointer;
              transition: background 0.1s;
              &:hover { background: var(--el-fill-color-light); }
              &.is-checked {
                background: var(--el-color-primary-light-9);
                border-left: 3px solid var(--el-color-primary);
                padding-left: 5px;
              }
              .field-label {
                flex: 1;
                font-size: 13px;
                color: var(--el-text-color-regular);
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }
          }
        }
        .pool-empty {
          text-align: center;
          color: var(--el-text-color-placeholder);
          font-size: 12px;
          padding: 30px 0;
        }
      }
    }

    /* 右：设计区 */
    .designer-stage {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;        /* 预览与列管理间距 12px -> 8px */

      /* 实时表头预览 */
      .stage-preview {
        border: 1px solid var(--el-border-color);
        border-radius: 8px;
        overflow: hidden;
        .stage-preview-title {
          display: flex;
          align-items: center;
          padding: 8px 12px;
          font-size: 13px;
          font-weight: 600;
          color: var(--el-text-color-primary);
          background: var(--el-fill-color-light);
          border-bottom: 1px solid var(--el-border-color);
          .preview-count {
            margin-left: auto;
            font-weight: 400;
            font-size: 12px;
            color: var(--el-color-primary);
          }
        }
        .preview-canvas {
          padding: 10px 12px;
          overflow-x: auto;
          .preview-empty {
            text-align: center;
            color: var(--el-text-color-placeholder);
            font-size: 12px;
            padding: 22px 0;
            border: 1px dashed var(--el-border-color);
            border-radius: 4px;
          }
          .preview-header-grid {
            display: grid;
            min-width: max-content;
            border: 1px solid var(--el-border-color);
            border-bottom: none;
            border-radius: 4px 4px 0 0;
            overflow: hidden;
            .preview-group-cell {
              padding: 6px 10px;
              background: #ebeef5;
              border-right: 1px solid var(--el-border-color);
              border-bottom: 1px solid var(--el-border-color);
              font-size: 12px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              text-align: center;
              overflow: hidden;
              text-overflow: ellipsis;
              white-space: nowrap;
            }
            .preview-field-cell {
              display: flex;
              align-items: center;
              gap: 5px;
              padding: 6px 10px;
              background: #f5f7fa;
              border-right: 1px solid var(--el-border-color);
              font-size: 12px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              .cell-label {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }
            .preview-cell-span2 {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 5px;
              padding: 6px 10px;
              background: #f5f7fa;
              border-right: 1px solid var(--el-border-color);
              font-size: 12px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              .cell-label {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }
          }
          .preview-header-row {
            display: flex;
            min-width: max-content;
            border: 1px solid var(--el-border-color);
            border-bottom: none;
            border-radius: 4px 4px 0 0;
            overflow: hidden;
            .preview-cell {
              display: flex;
              align-items: center;
              gap: 5px;
              padding: 8px 10px;
              background: #f5f7fa;
              border-right: 1px solid var(--el-border-color);
              font-size: 12px;
              font-weight: 600;
              color: var(--el-text-color-primary);
              flex-shrink: 0;
              &:last-child { border-right: none; }
              .cell-label {
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
              }
            }
          }
          .preview-data-row {
            display: grid;
            border: 1px solid var(--el-border-color);
            border-bottom: none;
            .preview-data-cell {
              padding: 6px 10px;
              font-size: 11px;
              color: var(--el-text-color-placeholder);
              border-right: 1px solid var(--el-border-color-lighter);
              border-bottom: 1px solid var(--el-border-color-lighter);
              &:last-child { border-right: none; }
            }
          }
          .preview-summary-row {
            display: grid;
            border: 1px solid var(--el-border-color);
            border-radius: 0 0 4px 4px;
            .preview-summary-cell {
              padding: 5px 10px;
              font-size: 11px;
              color: var(--el-color-success);
              font-weight: 600;
              background: var(--el-color-success-light-9);
              border-right: 1px solid var(--el-border-color-lighter);
              &:last-child { border-right: none; }
            }
          }
        }
      }

      /* 列管理（分组式） */
      .stage-list {
        flex: 1;
        min-height: 0;
        border: 1px solid var(--el-border-color);
        border-radius: 8px;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        .stage-list-title {
          display: flex;
          align-items: center;
          padding: 8px 12px;
          font-size: 13px;
          font-weight: 600;
          color: var(--el-text-color-primary);
          background: var(--el-fill-color-light);
          border-bottom: 1px solid var(--el-border-color);
          flex-wrap: nowrap;
          white-space: nowrap;
          .stage-list-tip {
            margin-left: auto;
            font-weight: 400;
            font-size: 11px;
            color: var(--el-text-color-placeholder);
            white-space: nowrap;
          }
        }
        .stage-list-body {
          flex: 1;
          overflow-y: auto;
          padding: 6px;
          .stage-empty {
            text-align: center;
            color: var(--el-text-color-placeholder);
            font-size: 12px;
            padding: 24px 0;
          }

          /* 分组块 */
          .col-group-block {
            margin-bottom: 8px;
            border: 1px dashed transparent;
            border-radius: 6px;
            transition: all 0.15s;
            &.is-group-hover {
              border-color: var(--el-color-primary);
              background: var(--el-color-primary-light-9);
            }
            &:last-child { margin-bottom: 0; }

            /* 分组头 */
            .col-group-header {
              display: flex;
              align-items: center;
              padding: 5px 8px;
              margin-bottom: 2px;
              border-radius: 4px;
              background: linear-gradient(90deg, var(--el-fill-color-light), transparent);
              font-size: 12px;
              .group-fold {
                display: flex; align-items: center; justify-content: center;
                width: 20px; height: 20px; cursor: pointer;
                margin-right: 4px; border-radius: 3px;
                &:hover { background: var(--el-fill-color); }
                .el-icon { font-size: 12px; color: var(--el-text-color-secondary); }
              }
              .group-name {
                font-weight: 600; color: var(--el-text-color-primary);
                font-size: 13px; cursor: text;
              }
              .group-count {
                margin-left: 8px; padding: 0 6px;
                background: var(--el-fill-color); border-radius: 10px;
                font-size: 11px; color: var(--el-text-color-secondary);
                line-height: 18px;
              }
              .group-drop-hint {
                margin-left: 12px; font-size: 11px;
                color: var(--el-color-primary); font-weight: 500;
              }
              .group-actions {
                margin-left: auto;
                display: flex; gap: 2px;
              }
              .col-group-rename-input {
                width: 180px; margin-right: 8px;
              }
            }

            /* 未分组区标题 */
            &.is-ungrouped > .col-group-ungrouped-title {
              background: linear-gradient(90deg, var(--el-color-success-light-9), transparent);
              .group-name {
                color: var(--el-color-success); font-weight: 600; font-size: 12px;
              }
            }

            /* 组内字段列表 */
            .col-group-items {
              padding: 0 0 0 4px;
            }

            /* 字段行 */
            .col-manage-row {
              display: flex; align-items: center; gap: 0;
              padding: 4px 6px 4px 18px;
              border-radius: 4px;
              border-bottom: 1px dashed var(--el-border-color-lighter);
              position: relative;
              &:before {
                content: ''; position: absolute; left: 6px; top: 8px; bottom: 0;
                width: 1px; background: var(--el-border-color-lighter);
              }
              &:last-child { border-bottom: none; &:before { display: none; } }
              &:hover { background: var(--el-fill-color-light); }
              &.is-dragging { opacity: 0.5; background: var(--el-color-primary-light-9); }
              .drag-handle {
                width: 14px; height: 20px; cursor: grab; flex-shrink: 0;
                background-image: radial-gradient(circle, var(--el-text-color-placeholder) 1.5px, transparent 1.5px);
                background-size: 6px 6px; background-position: 0 2px;
                opacity: 0.7; margin-right: 8px;
                &:hover { opacity: 1; }
                &:active { cursor: grabbing; }
              }
              .col-label-input { flex: 1; min-width: 0; margin-right: 12px; }
              .col-width-label {
                font-size: 12px; color: var(--el-text-color-regular);
                font-weight: 500; white-space: nowrap;
                background: var(--el-fill-color-light);
                border: 1px solid var(--el-border-color-lighter);
                border-radius: 4px 0 0 4px;
                height: 28px; line-height: 28px;
                padding: 0 6px; border-right: none; flex-shrink: 0;
              }
              .col-width-unit {
                font-size: 12px; color: var(--el-text-color-secondary);
                white-space: nowrap;
                background: var(--el-fill-color-light);
                border: 1px solid var(--el-border-color-lighter);
                border-radius: 0 4px 4px 0;
                height: 28px; line-height: 28px;
                padding: 0 6px; border-left: none;
                margin-left: -1px; flex-shrink: 0;
              }
              .row-actions {
                margin-left: 8px; display: flex; gap: 2px; flex-shrink: 0;
              }
            }
          }
        }
      }
    }
  /* 穿透 el-input-number，使其和左右标签无缝贴合 */
  :deep(.col-width-label + .el-input-number .el-input__wrapper) {
    border-radius: 0;
    border-left: none;
    border-right: none;
    box-shadow: none;
  }
  :deep(.col-width-label + .el-input-number .el-input__inner) {
    text-align: center;
  }
  :deep(.col-manage-row .el-input-number) {
    width: 96px !important;
  }
  }

  /* 底部统计 + 操作 */
  .designer-footer {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    .footer-info {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--el-text-color-secondary);
      .footer-count {
        font-size: 14px;
        color: var(--el-color-primary);
      }
      .footer-hint {
        color: var(--el-text-color-placeholder);
      }
    }
    .footer-btns {
      margin-left: auto;
      display: flex;
      gap: 8px;
    }
  }

  /* 字段来源色点语义（基础=蓝 / 汇总=橙 / 动态=紫） */
  .field-dot, .cell-dot, .legend-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .field-dot.src-subject, .cell-dot.src-subject, .legend-dot.src-subject { background: #409eff; }
  .field-dot.src-agg, .cell-dot.src-agg, .legend-dot.src-agg { background: #e6a23c; }
  .field-dot.src-dynamic, .cell-dot.src-dynamic, .legend-dot.src-dynamic { background: #a855f7; }
  .field-dot.src-dynamic, .cell-dot.src-dynamic { background: #9254de; }

  /* 预览合计行（与导出 Excel 的合计行对应）：底色 + 加粗 */
  :deep(tr.preview-summary-tr) {
    background-color: var(--el-fill-color-light);
    td { font-weight: 600; }
  }
</style>
<style lang="scss">
/* 字段设计器弹窗：append-to-body → 脱离 scoped 样式，所以用非 scoped 全局样式。
   注意：el-dialog 的 class 属性会 fallthrough 到 .el-dialog 元素自身上（不是外层 overlay），
   所以必须用复合选择器 .el-dialog.report-designer-dialog（同一元素两个 class），
   而不是后代选择器 .report-designer-dialog .el-dialog（那要求父子关系，匹配不到）。 */
.el-dialog.report-designer-dialog {
  height: 90vh;
  max-height: 90vh;
  margin: 5vh auto !important;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;

  .el-dialog__header {
    flex-shrink: 0;
    padding: 6px 16px 6px;    /* 缩小 header padding（原 14px 12px → 6px 6px，高度约减半） */
    margin-right: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
  }
  .el-dialog__header .el-dialog__title {
    font-size: 15px;
    line-height: 0.7;
  }
  .el-dialog__headerbtn {
    top: 6px;                 /* 关闭按钮同步上移，与缩小后的 header 对齐 */
  }
  .el-dialog__body {
    flex: 1;
    padding: 8px 12px;    /* 缩小 body padding，给编辑区更多空间 */
    overflow: hidden;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
  }
  .el-dialog__footer {
    display: none;   /* 隐藏空的原生 footer（实际按钮在 body 内的 .designer-footer） */
  }
}

/* 导出弹窗 + 上报记录弹窗（append-to-body → 全局样式） */
.export-confirm {
  .hint-strong { color: var(--el-color-primary); font-size: 14px; }
  .export-tip {
    margin-top: 6px;
    font-size: 13px;
    .ok { color: var(--el-color-success); font-weight: 600; }
    .no { color: var(--el-color-danger); font-weight: 600; }
    .tip-sub { color: var(--el-text-color-secondary); font-size: 12px; }
  }
}

/* 上报记录弹窗 · 按记录页签（含历史导入补录行：batchId 为空） */
.submit-log-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  .submit-log-tip {
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

/* 修改历史上报时间弹窗的说明文字 */
.log-time-tip {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

/* 预览区「按单位合并单元格」开关 */
.preview-head {
  .preview-merge-toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: 12px;
    padding-left: 12px;
    border-left: 1px solid var(--el-border-color-lighter);
    .merge-label { font-size: 13px; font-weight: 600; color: var(--el-text-color-primary); }
    .merge-help { font-size: 14px; color: var(--el-text-color-secondary); cursor: help; }
  }
}

/* 工具栏「上报记录」复选框（仅「只定未验及补之前扣除项目」报表显示） */
.submit-toggle {
  margin-right: 6px;
  height: auto;
  font-weight: 600;
  .submit-toggle-tip {
    margin-left: 4px;
    font-size: 12px;
    font-weight: 400;
    color: var(--el-text-color-placeholder);
  }
}
</style>

