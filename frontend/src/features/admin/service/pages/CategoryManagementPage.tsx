import { Filter, Layers } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import Button from '@/components/atoms/Button';
import Select from '@/components/atoms/Select';
import Table from '@/components/data-table/Table';
import AppBreadcrumb from '@/components/molecules/AppBreadcrumb';
import { AppModal } from '@/components/molecules/AppModal';
import PageHeader from '@/components/molecules/PageHeader';
import SearchInput from '@/components/molecules/SearchInput';
import { useUrlFilterParams } from '@/hooks/useUrlFilterParams';
import type { Category } from '@/types/category';
import { handleApiError } from '@/utils/handleApiError';

import categoryColumns from '../components/CategoryColumns';
import { CategoryModal } from '../components/CategoryModal';
import { useCategoryMutations } from '../hooks/useCategoryMutations';

import type { CategoryFormData } from '../validation/categorySchema';

export default function CategoryManagementPage() {
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const { pageIndex, pageSize, parentId, search, status, updateParams } = useUrlFilterParams<{
    parentId: string | null;
  }>([{ key: 'parentId' }]);

  const {
    addCategoryMutation,
    updateCategoryMutation,
    toggleStatusMutation,
    categoryAncestors,
    data,
    isLoading,
    isError,
    error,
    parentCategory,
  } = useCategoryMutations({ pageIndex, pageSize, search, status, parentId });

  const currentLevel = parentCategory ? parentCategory.level + 1 : 1;

  useEffect(() => {
    if (isError) {
      toast.error(handleApiError(error));
    }
  }, [isError, error]);

  const breadcrumbItems = [
    {
      label: 'Categories',
      href: '/admin/categories',
      onClick: (e: React.MouseEvent) => {
        e.preventDefault();
        updateParams({ parentId: null, page: 0 });
      },
    },
  ];

  if (categoryAncestors?.length) {
    categoryAncestors.forEach(ancestor => {
      breadcrumbItems.push({
        label: ancestor.name,
        href: '#',
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          updateParams({
            parentId: ancestor.id,
            page: 0,
          });
        },
      });
    });
  }

  const openStatusModal = useCallback((category: Category) => {
    setSelectedCategory(category);
    setStatusModalOpen(true);
  }, []);

  const handleSearchChange = useCallback(
    (v: string) => {
      updateParams({ search: v, page: 0, parentId });
    },
    [parentId, updateParams]
  );

  const onEdit = useCallback((category: Category) => {
    setEditingCategory(category);
    setCategoryModalOpen(true);
  }, []);

  const onViewChild = useCallback(
    (categoryId: string) => {
      updateParams({ parentId: categoryId, page: 0 });
    },
    [updateParams]
  );

  const columns = useMemo(
    () => categoryColumns(currentLevel, openStatusModal, onEdit, onViewChild),
    [currentLevel, openStatusModal, onEdit, onViewChild]
  );

  const handleCategorySubmit = async (categoryData: CategoryFormData) => {
    if (editingCategory) {
      await updateCategoryMutation.mutateAsync({
        id: editingCategory.id,
        data: categoryData,
      });
    } else {
      await addCategoryMutation.mutateAsync(categoryData);
    }
  };

  const handleCloseCategoryModal = () => {
    setCategoryModalOpen(false);
    setEditingCategory(null);
  };

  return (
    <main className="p-4 lg:p-6">
      <div className="flex items-center justify-between">
        <PageHeader title="Category Management" />
        <Button
          variant="blue"
          disabled={isError}
          size="lg"
          onClick={() => setCategoryModalOpen(true)}
          iconLeft={<Layers />}
        >
          Add Category
        </Button>
      </div>
      <div className="mb-4">
        <AppBreadcrumb items={breadcrumbItems} />
      </div>
      <div className="bg-card border rounded-xl p-6 pb-0 mt-12">
        <div className="grid sm:grid-cols-12 gap-4">
          <div className="sm:col-span-7">
            <SearchInput
              disabled={isError}
              placeholder="Search categories..."
              value={search}
              onChange={handleSearchChange}
            />
          </div>
          <div className="sm:col-span-5">
            <Select
              value={status}
              onChange={v => updateParams({ status: v, page: 0 })}
              leftIcon={<Filter />}
              disabled={isError}
              options={[
                { label: 'All Status', value: 'all' },
                { label: 'Active', value: 'active' },
                { label: 'Blocked', value: 'blocked' },
              ]}
            />
          </div>
        </div>
      </div>
      <Table
        columns={columns}
        data={data?.categories ?? []}
        total={data?.total}
        pageIndex={pageIndex}
        pageSize={pageSize}
        pageCount={Math.ceil((data?.total ?? 0) / pageSize) || 1}
        manual={{
          serverSidePagination: true,
        }}
        isLoading={isLoading}
        onPageChange={p => updateParams({ page: p })}
        onPageSizeChange={s => updateParams({ pageSize: s, page: 0 })}
      />

      <AppModal
        open={statusModalOpen}
        onClose={() => setStatusModalOpen(false)}
        isTitleHidden={true}
        confirmText={selectedCategory?.isAvailable ? 'Block' : 'Unblock'}
        onConfirm={() => {
          if (!selectedCategory?.id) {
            return;
          }
          toggleStatusMutation.mutate(selectedCategory?.id, {
            onSuccess: () => setStatusModalOpen(false),
          });
        }}
        className="sm:mx-1"
      >
        <span className="block mb-2">
          Are you sure you want to {selectedCategory?.isAvailable ? 'Block' : 'Unblock'}{' '}
          <b>{selectedCategory?.name}</b>
        </span>
      </AppModal>

      <CategoryModal
        open={categoryModalOpen}
        onClose={handleCloseCategoryModal}
        onSubmit={handleCategorySubmit}
        category={editingCategory}
        parentCategory={parentCategory}
      />
    </main>
  );
}
