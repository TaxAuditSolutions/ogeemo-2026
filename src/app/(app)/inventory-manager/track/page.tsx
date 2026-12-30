
'use client';

import React, { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { InventoryList } from '@/components/inventory/InventoryList';
import { UpdateStockCard } from '@/components/inventory/update-stock-card';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { OgeemoIcon, OgeemoInfoIcon as Info } from '@/components/icons/ogeemo-icons';
import { Plus, ShoppingCart, ChevronLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { addInventoryItem, type Item as InventoryItem, type InventoryLog, deleteInventoryItem, getInventoryItems, getInventoryLogs } from '@/services/inventory-service';
import { ItemFormDialog } from '@/components/inventory/item-form-dialog';
import { ItemHistoryDialog } from '@/components/inventory/item-history-dialog';
import { getContacts, type Contact } from '@/services/contact-service';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export default function InventoryTrackPage() {
    const [newItemName, setNewItemName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { toast } = useToast();
    const { user } = useAuth();
    
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [itemToEdit, setItemToEdit] = useState<InventoryItem | null>(null);
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [isInfoOpen, setIsInfoOpen] = useState(false);
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
    const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
    const [historyLogs, setHistoryLogs] = useState<InventoryLog[]>([]);
    
    const [items, setItems] = useState<InventoryItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const loadData = useCallback(async () => {
        if (!user) {
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const [fetchedItems, fetchedContacts] = await Promise.all([
                getInventoryItems(user.uid),
                getContacts(user.uid),
            ]);
            setItems(fetchedItems);
            setContacts(fetchedContacts);
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Error', description: `Failed to load data: ${'' + error.message}`});
        } finally {
            setIsLoading(false);
        }
    }, [user, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);


    const handleAddNewItem = async () => {
        if (!user || isSubmitting) return;
        const name = newItemName.trim();
        if (!name) {
            toast({ variant: 'destructive', title: 'Item name is required.' });
            return;
        }
        const twin = items.find(i => i.name.trim().toLowerCase() === name.toLowerCase());
        if (twin) {
            toast({ variant: 'destructive', title: 'Item already exists', description: `"${twin.name}" is already in your inventory. Search for it under Update Existing Item Stock to change its stock.` });
            return;
        }
        setIsSubmitting(true);
        try {
            await addInventoryItem({
                name,
                type: 'Product for Sale',
                stockQuantity: 0,
                userId: user.uid,
            });
            toast({ title: 'Item Added', description: `"${name}" added with 0 stock. Open it to set its cost and price.` });
            setNewItemName('');
            await loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Failed to add item', description: error.message });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const handleDeleteItem = async (itemId: string) => {
        try {
            await deleteInventoryItem(itemId);
            toast({ title: 'Item Deleted', description: 'Its stock history is kept.' });
            await loadData();
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Delete failed', description: error.message });
        }
    };

    const handleViewHistory = async (item: InventoryItem) => {
        setHistoryItem(item);
        setHistoryLogs([]);
        try {
            const logs = await getInventoryLogs(user?.uid);
            setHistoryLogs(logs.filter(log => log.itemId === item.id));
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Could not load history', description: error.message });
        }
    };

    const itemPendingDelete = items.find(i => i.id === pendingDeleteId) || null;
    const confirmDelete = async () => {
        if (pendingDeleteId) await handleDeleteItem(pendingDeleteId);
        setPendingDeleteId(null);
    };
    
    const handleItemSave = () => {
        setIsFormOpen(false);
        setItemToEdit(null);
        loadData();
    };
    
    const handleEditItem = (item: InventoryItem) => {
        setItemToEdit(item);
        setIsFormOpen(true);
    };

  return (
    <>
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div className="print:hidden">
          <Link
            href="/inventory-manager"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Inventory Hub
          </Link>
        </div>

        <header className="print:hidden flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <OgeemoIcon name="inventory" className="h-10 w-10" framed={false} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                Inventory Central
              </h1>
              <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                Manage stock levels, pricing, suppliers, and transaction history.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setIsInfoOpen(true)}
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
            >
              <Info className="mr-2 h-4 w-4 text-[#0c6b53] dark:text-emerald-400" />
              Guide
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
            >
              <Link href="/accounting/ledgers">
                <OgeemoIcon name="my-ledger" className="mr-2 h-4 w-4" framed={false} />
                General Ledger
              </Link>
            </Button>
            <Button
              asChild
              className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
            >
              <Link href="/inventory-manager/pos">
                <ShoppingCart className="mr-2 h-4 w-4" /> Point of Sale
              </Link>
            </Button>
          </div>
        </header>

        <div className="w-full space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <UpdateStockCard
              items={items}
              isLoading={isLoading}
              onItemSelected={handleEditItem}
            />
            <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
                <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                  Add New Item
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                  Quickly add a new item name to your inventory catalog.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <div className="space-y-2">
                  <Label htmlFor="new-item-name" className="text-slate-700 dark:text-slate-300">
                    New Item Name
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="new-item-name"
                      placeholder="Enter item name..."
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleAddNewItem(); }}
                      disabled={isSubmitting}
                      className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"
                    />
                    <Button
                      onClick={handleAddNewItem}
                      disabled={isSubmitting}
                      className="h-10 rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white px-4 font-medium shadow-xs"
                    >
                      <Plus className="mr-1.5 h-4 w-4" />
                      {isSubmitting ? 'Adding...' : 'Add'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <InventoryList 
              items={items} 
              isLoading={isLoading} 
              onItemDelete={setPendingDeleteId}
              onViewHistory={handleViewHistory}
              contacts={contacts}
              onEditItem={handleEditItem}
            />
          </div>
        </div>
      </div>
      <ItemFormDialog 
          isOpen={isFormOpen} 
          onOpenChange={setIsFormOpen} 
          itemToEdit={itemToEdit} 
          onSave={handleItemSave}
          onDelete={handleDeleteItem}
          contacts={contacts}
          existingItems={items}
      />
      <ItemHistoryDialog
          isOpen={!!historyItem}
          onOpenChange={(open) => { if (!open) setHistoryItem(null); }}
          item={historyItem}
          logs={historyLogs}
      />
      <AlertDialog open={!!itemPendingDelete} onOpenChange={(open) => { if (!open) setPendingDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this item?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes "{itemPendingDelete?.name}" and its {itemPendingDelete?.stockQuantity ?? 0} in stock. Its stock history is kept. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
       <Dialog open={isInfoOpen} onOpenChange={setIsInfoOpen}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
                <DialogTitle>About Inventory Central</DialogTitle>
            </DialogHeader>
            <div className="py-4 max-h-[60vh] overflow-y-auto pr-2">
                <Accordion type="single" collapsible defaultValue="item-1">
                    <AccordionItem value="item-1">
                        <AccordionTrigger>Adding & Updating Items</AccordionTrigger>
                        <AccordionContent>
                           <ul className="list-disc space-y-2 pl-5">
                             <li>Use the "Add New Item" card for a quick entry with just a name.</li>
                             <li>Use the "Update Existing Item Stock" card to search for an item and open the full edit form.</li>
                             <li>From the edit form, you can change all details including SKU, quantity, supplier, cost, and price.</li>
                           </ul>
                        </AccordionContent>
                    </AccordionItem>
                    <AccordionItem value="item-2">
                        <AccordionTrigger>Logging Transactions</AccordionTrigger>
                        <AccordionContent>
                          <ul className="list-disc space-y-2 pl-5">
                            <li>Every change to an item's quantity is automatically logged as a transaction.</li>
                            <li>When updating stock from the form, it creates an "Adjustment" log entry.</li>
                            <li>Using the Point of Sale creates a "Sale" transaction log and decrements stock.</li>
                          </ul>
                        </AccordionContent>
                    </AccordionItem>
                     <AccordionItem value="item-3">
                        <AccordionTrigger>Point of Sale (POS)</AccordionTrigger>
                        <AccordionContent>
                          <p>The Point of Sale screen allows you to quickly process a sale of multiple items, automatically updating your inventory levels and creating a "Sale" transaction log for each item sold.</p>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </div>
            <DialogFooter>
                <Button onClick={() => setIsInfoOpen(false)}>Close</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
