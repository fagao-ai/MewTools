<template>
  <div class="plugin-manager">
    <div class="manager-header">
      <h2>Plugin Manager</h2>
      <div class="actions">
        <Button
          label="Install Plugin"
          icon="pi pi-download"
          @click="handleInstall"
          :loading="installing"
        />
        <Button
          label="Package Plugin"
          icon="pi pi-box"
          severity="secondary"
          @click="showPackageDialog = true"
        />
      </div>
    </div>

    <div class="plugin-list">
      <DataTable
        v-model:selection="selectedPlugin"
        :value="allPlugins"
        :loading="loading"
        selectionMode="single"
        dataKey="id"
        paginator
        :rows="10"
        :rowsPerPageOptions="[10, 20, 50]"
        class="plugins-table"
      >
        <Column field="name" header="Name" sortable style="min-width: 200px">
          <template #body="{ data }">
            <div class="plugin-name-cell">
              <i class="pi pi-box" style="margin-right: 8px"></i>
              <span>{{ data.name }}</span>
              <Tag
                v-if="data.source === 'builtin'"
                value="Built-in"
                severity="info"
                class="ml-2"
              />
            </div>
          </template>
        </Column>

        <Column field="version" header="Version" sortable style="width: 100px" />
        <Column field="author" header="Author" sortable style="min-width: 150px" />
        <Column field="type" header="Type" sortable style="width: 100px">
          <template #body="{ data }">
            <Tag :value="data.type" :severity="getTypeSeverity(data.type)" />
          </template>
        </Column>

        <Column header="Status" style="width: 100px">
          <template #body="{ data }">
            <InputSwitch
              v-model="data.enabled"
              @change="togglePlugin(data)"
            />
          </template>
        </Column>

        <Column header="Actions" style="width: 150px">
          <template #body="{ data }">
            <div class="action-buttons">
              <Button
                icon="pi pi-info-circle"
                severity="info"
                text
                rounded
                @click="viewDetails(data)"
                title="Details"
              />
              <Button
                icon="pi pi-box"
                severity="secondary"
                text
                rounded
                @click="packagePluginAction(data)"
                title="Package"
              />
              <Button
                v-if="data.source === 'user'"
                icon="pi pi-trash"
                severity="danger"
                text
                rounded
                @click="confirmUninstall(data)"
                title="Uninstall"
              />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Plugin Details Dialog -->
    <Dialog
      v-model:visible="detailsVisible"
      :header="selectedPluginDetails?.name"
      :style="{ width: '600px' }"
      modal
    >
      <div v-if="selectedPluginDetails" class="plugin-details">
        <div class="detail-row">
          <strong>ID:</strong>
          <span>{{ selectedPluginDetails.id }}</span>
        </div>
        <div class="detail-row">
          <strong>Version:</strong>
          <span>{{ selectedPluginDetails.version }}</span>
        </div>
        <div class="detail-row">
          <strong>Author:</strong>
          <span>{{ selectedPluginDetails.author }}</span>
        </div>
        <div class="detail-row">
          <strong>Type:</strong>
          <Tag :value="selectedPluginDetails.type" :severity="getTypeSeverity(selectedPluginDetails.type)" />
        </div>
        <div class="detail-row">
          <strong>Source:</strong>
          <Tag :value="selectedPluginDetails.source" />
        </div>
        <div class="detail-row">
          <strong>Installed:</strong>
          <span>{{ formatDate(selectedPluginDetails.installedAt) }}</span>
        </div>

        <Divider />

        <div v-if="selectedPluginDetails.permissions" class="permissions">
          <strong>Permissions:</strong>
          <ul>
            <li v-if="selectedPluginDetails.permissions.clipboard">
              <i class="pi pi-check-circle text-green-500"></i> Clipboard Access
            </li>
            <li v-if="selectedPluginDetails.permissions.filesystem">
              <i class="pi pi-check-circle text-green-500"></i> Filesystem Access
              <ul v-if="selectedPluginDetails.permissions.filesystem.read?.length">
                <li v-for="path in selectedPluginDetails.permissions.filesystem.read" :key="path">
                  Read: {{ path }}
                </li>
              </ul>
            </li>
            <li v-if="selectedPluginDetails.permissions.network">
              <i class="pi pi-check-circle text-green-500"></i> Network Access
            </li>
            <li v-if="selectedPluginDetails.permissions.shell">
              <i class="pi pi-check-circle text-green-500"></i> Shell Access
            </li>
          </ul>
        </div>
      </div>
    </Dialog>

    <!-- Package Plugin Dialog -->
    <Dialog
      v-model:visible="showPackageDialog"
      header="Package Plugin"
      :style="{ width: '500px' }"
      modal
    >
      <div class="package-form">
        <div class="field">
          <label for="plugin-select">Select Plugin:</label>
          <Dropdown
            id="plugin-select"
            v-model="selectedPluginToPackage"
            :options="packablePlugins"
            optionLabel="name"
            placeholder="Choose a plugin..."
            class="w-full"
          />
        </div>

        <div class="package-actions">
          <Button
            label="Create Package"
            icon="pi pi-box"
            @click="handlePackage"
            :disabled="!selectedPluginToPackage"
            :loading="packaging"
          />
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import Button from 'primevue/button';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import Dialog from 'primevue/dialog';
import InputSwitch from 'primevue/inputswitch';
import Dropdown from 'primevue/dropdown';
import Tag from 'primevue/tag';
import Divider from 'primevue/divider';

import { pluginInstaller } from '../core/plugin-installer';
import { pluginPackager } from '../core/plugin-packager';
import type { InstalledPluginInfo } from '../core/plugin-installer';

const loading = ref(false);
const installing = ref(false);
const packaging = ref(false);
const allPlugins = ref<InstalledPluginInfo[]>([]);
const selectedPlugin = ref<InstalledPluginInfo | null>(null);
const detailsVisible = ref(false);
const selectedPluginDetails = ref<InstalledPluginInfo | null>(null);
const showPackageDialog = ref(false);
const selectedPluginToPackage = ref<InstalledPluginInfo | null>(null);

const confirm = useConfirm();
const toast = useToast();

const packablePlugins = computed(() => {
  return allPlugins.value.filter(p => p.source === 'builtin' || p.source === 'user');
});

async function loadPlugins() {
  loading.value = true;
  try {
    allPlugins.value = await pluginInstaller.listInstalled();
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.message || 'Failed to load plugins',
      life: 3000,
    });
  } finally {
    loading.value = false;
  }
}

async function handleInstall() {
  installing.value = true;
  try {
    const result = await pluginInstaller.installFromFile();
    toast.add({
      severity: 'success',
      summary: 'Plugin Installed',
      detail: `${result.pluginId} has been installed successfully`,
      life: 3000,
    });
    await loadPlugins();
  } catch (err: any) {
    if (err.message !== 'No file selected') {
      toast.add({
        severity: 'error',
        summary: 'Installation Failed',
        detail: err.message,
        life: 5000,
      });
    }
  } finally {
    installing.value = false;
  }
}

async function togglePlugin(plugin: InstalledPluginInfo) {
  try {
    if (plugin.enabled) {
      await pluginInstaller.enable(plugin.id);
      toast.add({
        severity: 'success',
        summary: 'Plugin Enabled',
        detail: `${plugin.name} has been enabled`,
        life: 2000,
      });
    } else {
      await pluginInstaller.disable(plugin.id);
      toast.add({
        severity: 'info',
        summary: 'Plugin Disabled',
        detail: `${plugin.name} has been disabled`,
        life: 2000,
      });
    }
  } catch (err: any) {
    toast.add({
      severity: 'error',
      summary: 'Error',
      detail: err.message || 'Failed to toggle plugin',
      life: 3000,
    });
    // Revert the switch
    plugin.enabled = !plugin.enabled;
  }
}

function viewDetails(plugin: InstalledPluginInfo) {
  selectedPluginDetails.value = plugin;
  detailsVisible.value = true;
}

function confirmUninstall(plugin: InstalledPluginInfo) {
  confirm.require({
    message: `Are you sure you want to uninstall "${plugin.name}"? This action cannot be undone.`,
    header: 'Confirm Uninstall',
    icon: 'pi pi-exclamation-triangle',
    rejectLabel: 'Cancel',
    acceptLabel: 'Uninstall',
    accept: async () => {
      try {
        await pluginInstaller.uninstall(plugin.id);
        toast.add({
          severity: 'success',
          summary: 'Plugin Uninstalled',
          detail: `${plugin.name} has been removed`,
          life: 3000,
        });
        await loadPlugins();
      } catch (err: any) {
        toast.add({
          severity: 'error',
          summary: 'Uninstall Failed',
          detail: err.message,
          life: 5000,
        });
      }
    },
  });
}

function packagePluginAction(plugin: InstalledPluginInfo) {
  selectedPluginToPackage.value = plugin;
  showPackageDialog.value = true;
}

async function handlePackage() {
  if (!selectedPluginToPackage.value) return;

  packaging.value = true;
  try {
    const result = await pluginPackager.packagePlugin({
      pluginId: selectedPluginToPackage.value.id,
      pluginType: selectedPluginToPackage.value.type as 'frontend' | 'backend' | 'hybrid',
    });

    toast.add({
      severity: 'success',
      summary: 'Plugin Packaged',
      detail: `Package saved to ${result.packagePath} (${pluginPackager.formatSize(result.sizeBytes)})`,
      life: 5000,
    });

    showPackageDialog.value = false;
    selectedPluginToPackage.value = null;
  } catch (err: any) {
    if (err.message !== 'User cancelled save operation') {
      toast.add({
        severity: 'error',
        summary: 'Packaging Failed',
        detail: err.message,
        life: 5000,
      });
    }
  } finally {
    packaging.value = false;
  }
}

function getTypeSeverity(type: string): 'success' | 'info' | 'warn' {
  switch (type) {
    case 'frontend':
      return 'success';
    case 'backend':
      return 'info';
    case 'hybrid':
      return 'warn';
    default:
      return 'info';
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
}

onMounted(() => {
  loadPlugins();

  // Listen for plugin events
  window.addEventListener('plugin-installed', loadPlugins);
  window.addEventListener('plugin-uninstalled', loadPlugins);
});
</script>

<style scoped>
.plugin-manager {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 20px;
  background: var(--surface-ground);
}

.manager-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.manager-header h2 {
  margin: 0;
  color: var(--text-color);
}

.actions {
  display: flex;
  gap: 10px;
}

.plugin-list {
  flex: 1;
  overflow: hidden;
}

.plugin-name-cell {
  display: flex;
  align-items: center;
}

.ml-2 {
  margin-left: 8px;
}

.action-buttons {
  display: flex;
  gap: 4px;
}

.plugin-details {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid var(--surface-border);
}

.detail-row strong {
  color: var(--text-color);
  min-width: 120px;
}

.permissions {
  margin-top: 10px;
}

.permissions strong {
  display: block;
  margin-bottom: 10px;
  color: var(--text-color);
}

.permissions ul {
  list-style: none;
  padding-left: 0;
  margin: 0;
}

.permissions li {
  padding: 4px 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.permissions ul ul {
  padding-left: 24px;
  margin-top: 4px;
}

.package-form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field label {
  font-weight: 600;
  color: var(--text-color);
}

.package-actions {
  display: flex;
  justify-content: flex-end;
}

.w-full {
  width: 100%;
}

.text-green-500 {
  color: #22c55e;
}
</style>
