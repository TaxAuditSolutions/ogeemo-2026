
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
import { Plus, ShoppingCart, X, ArrowLeft } from 'lucide-react';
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
      <div className="p-4 sm:p-6 h-full flex flex-col items-center max-w-6xl mx-auto">
        <header className="print:hidden flex flex-wrap items-start justify-between gap-4 w-full max-w-6xl mb-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border bg-white p-1.5 shadow-xs">
              <OgeemoIcon name="inventory" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-3xl font-bold font-headline text-primary">
                  Inventory Central
                </h1>
                <Button variant="ghost" size="icon" onClick={() => setIsInfoOpen(true)}>
                    <Info className="h-5 w-5 text-muted-foreground" />
                    <span className="sr-only">About Inventory Central</span>
                </Button>
              </div>
              <p className="text-muted-foreground">
                Manage your items and view their complete transaction history.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild>
                <Link href="/inventory-manager">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Inventory Hub
                </Link>
            </Button>
            <Button asChild>
                <Link href="/accounting/ledgers">
                    <OgeemoIcon name="my-ledger" className="mr-2 h-4 w-4" />
                    General Ledger
                </Link>
            </Button>
            <Button asChild>
                <Link href="/inventory-manager/pos">
                    <ShoppingCart className="mr-2 h-4 w-4" /> Point of Sale
                </Link>
            </Button>
             <Button asChild variant="ghost" size="icon">
                <Link href="/action-manager" aria-label="Close">
                    <X className="h-5 w-5" />
                </Link>
            </Button>
          </div>
        </header>
        <div className="w-full max-w-6xl space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <UpdateStockCard
                    items={items}
                    isLoading={isLoading}
                    onItemSelected={handleEditItem}
                />
                <Card>
                    <CardHeader className="bg-primary/5 border-b">
                        <CardTitle className="text-base">Add New Item</CardTitle>
                        <CardDescription>Quickly add a new item name to your inventory list.</CardDescription>
                    </CardHeader>
                        <CardContent>
                        <div className="space-y-2">
                            <Label htmlFor="new-item-name">New Item Name</Label>
                            <div className="flex gap-2">
                                <Input
                                    id="new-item-name"
                                    placeholder="Enter item name..."
                                    value={newItemName}
                                    onChange={(e) => setNewItemName(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleAddNewItem(); }}
                                    disabled={isSubmitting}
                                />
                                <Button onClick={handleAddNewItem} disabled={isSubmitting}>
                                    {isSubmitting ? 'Adding...' : 'Add'}
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
            <div className="bg-white p-4 rounded-lg shadow-sm">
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
