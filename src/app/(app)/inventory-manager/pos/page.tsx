
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { OgeemoIcon } from '@/components/icons/ogeemo-icons';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  ChevronLeft,
  ChevronsUpDown,
  Check,
  Plus,
  Trash2,
  ShoppingCart,
  LoaderCircle,
  Settings,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/context/auth-context';
import { getInventoryItems, type Item as InventoryItem, processSaleTransaction } from '@/services/inventory-service';
import { getTaxTypes, type TaxType } from '@/core/accounting-service';
import { ManageTaxTypesDialog } from '@/components/accounting/manage-tax-types-dialog';
import { calculateDocumentTotals } from '@/lib/document-totals';
import { checkSaleQuantity, isSellable, priceProblem, stockProblem } from '@/lib/inventory-sale';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


interface SaleItem extends InventoryItem {
  saleQuantity: number;
  taxType?: string;
  taxRate?: number;
}

export default function PointOfSalePage() {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [taxTypes, setTaxTypes] = useState<TaxType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cart, setCart] = useState<SaleItem[]>([]);
  
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [selectedTaxTypeId, setSelectedTaxTypeId] = useState<string>('none');
  const [quantity, setQuantity] = useState<number | ''>(1);
  
  const [isItemPopoverOpen, setIsItemPopoverOpen] = useState(false);
  const [isManageTaxDialogOpen, setIsManageTaxDialogOpen] = useState(false);

  const { user } = useAuth();
  const { toast } = useToast();

  const loadData = useCallback(async () => {
    if (!user) {
        setIsLoading(false);
        return;
    };
    setIsLoading(true);
    try {
      const [items, taxes] = await Promise.all([
          getInventoryItems(user.uid),
          getTaxTypes(user.uid),
      ]);
      setInventory(items);
      setTaxTypes(taxes);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not load inventory or tax data.' });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddItemToCart = () => {
    const itemToAdd = inventory.find(item => item.id === selectedItemId);
    if (!itemToAdd) {
      toast({ variant: 'destructive', title: 'Invalid Selection', description: 'Please select an item.' });
      return;
    }
    const checked = checkSaleQuantity(quantity);
    if (checked.quantity === null) {
      toast({ variant: 'destructive', title: 'Invalid Quantity', description: checked.error });
      return;
    }
    const priceIssue = priceProblem(itemToAdd.name, itemToAdd.price);
    if (priceIssue) {
      toast({ variant: 'destructive', title: 'No Selling Price', description: priceIssue });
      return;
    }

    // Stock is checked across every line of this item, whatever its tax type.
    const alreadyInCart = cart.filter(line => line.id === itemToAdd.id).reduce((sum, line) => sum + line.saleQuantity, 0);
    const stockIssue = stockProblem(itemToAdd.name, itemToAdd.stockQuantity, Math.round((alreadyInCart + checked.quantity) * 1000) / 1000);
    if (stockIssue) {
      toast({ variant: 'destructive', title: 'Insufficient Stock', description: stockIssue });
      return;
    }

    const selectedTaxType = taxTypes.find(t => t.id === selectedTaxTypeId);
    const taxName = selectedTaxType?.name || '';
    const quantityToAdd = checked.quantity;
    setCart(prevCart => {
      const existingItemIndex = prevCart.findIndex(line => line.id === itemToAdd.id && (line.taxType || '') === taxName);
      if (existingItemIndex > -1) {
        const updatedCart = [...prevCart];
        const existing = updatedCart[existingItemIndex];
        updatedCart[existingItemIndex] = { ...existing, saleQuantity: Math.round((existing.saleQuantity + quantityToAdd) * 1000) / 1000 };
        return updatedCart;
      }
      return [...prevCart, { ...itemToAdd, saleQuantity: quantityToAdd, taxType: selectedTaxType?.name, taxRate: selectedTaxType?.rate }];
    });

    setSelectedItemId(null);
    setQuantity(1);
  };

  const handleRemoveItem = (uniqueId: string) => {
    setCart(cart.filter(item => `${item.id}-${item.taxType}` !== uniqueId));
  };
  
  const handleCompleteSale = async () => {
    if (!user || cart.length === 0 || isProcessing) {
        if (cart.length === 0) toast({ variant: 'destructive', title: 'Cart Empty', description: 'Please add items to the sale first.' });
        return;
    }
    setIsProcessing(true);
    try {
        // The stock, prices and totals are checked again against the database when the sale is saved.
        const saleItems = cart.map(item => ({ itemId: item.id, quantitySold: item.saleQuantity, taxRate: item.taxRate }));
        const result = await processSaleTransaction(user.uid, saleItems);
        toast({
            title: 'Sale Completed!',
            description: `${formatCurrency(result.total)} recorded (tax ${formatCurrency(result.tax)}). Inventory and income ledger updated.`,
            action: (
                <Button variant="link" asChild>
                    <Link href="/accounting/ledgers?tab=income">View Ledger</Link>
                </Button>
            )
        });
        setCart([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Sale Not Completed',
            description: error.message
        });
    } finally {
        setIsProcessing(false);
        // Show the stock as it is now, whether the sale went through or was refused.
        await loadData();
    }
  };

  const sellable = useMemo(() => inventory.filter(isSellable), [inventory]);
  const selectedItem = inventory.find(item => item.id === selectedItemId);
  // Whole cents, line by line, the same way the sale is recorded, so the total on screen is the total charged.
  const { subtotal, tax: taxTotal, total: grandTotal } = useMemo(
    () => calculateDocumentTotals(cart.map(item => ({ quantity: item.saleQuantity, price: item.price || 0, taxRate: item.taxRate }))),
    [cart]
  );

  return (
    <>
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8 sm:py-8">
        <div>
            <Link
                href="/inventory-manager/track"
                className="inline-flex items-center gap-1 text-sm font-medium text-[#0c6b53] dark:text-emerald-400 transition-opacity hover:opacity-80"
            >
                <ChevronLeft className="h-4 w-4" />
                Back to Inventory Central
            </Link>
        </div>

        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                    <OgeemoIcon name="inventory" className="h-10 w-10" framed={false} />
                </div>
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-headline tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
                        Point of Sale
                    </h1>
                    <p className="mt-1 text-sm sm:text-base text-slate-500 dark:text-slate-400">
                        Record a new sale transaction and automatically update stock and income ledgers.
                    </p>
                </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
                <Button asChild variant="outline" className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700">
                    <Link href="/accounting/ledgers">
                        <OgeemoIcon name="my-ledger" className="mr-2 h-4 w-4" framed={false} />
                        General Ledger
                    </Link>
                </Button>
            </div>
        </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
              <CardTitle className="text-base font-semibold text-[#23433a] dark:text-emerald-200">
                Add Item to Sale
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                Pick an in-stock item, tax rate, and quantity.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-6">
              <div className="space-y-2">
                <Label className="text-slate-700 dark:text-slate-300">Select Item</Label>
                <Popover open={isItemPopoverOpen} onOpenChange={setIsItemPopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      className="h-10 w-full justify-between rounded-xl border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-950 font-normal"
                    >
                      <span className="truncate">{selectedItem?.name || "Select an item..."}</span>
                      {isLoading ? <LoaderCircle className="ml-2 h-4 w-4 animate-spin" /> : <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                    <Command>
                      <CommandInput placeholder="Search inventory..." />
                      <CommandList>
                        <CommandEmpty>No items found.</CommandEmpty>
                        <CommandGroup>
                          {sellable.map((item) => (
                            <CommandItem
                              key={item.id}
                              value={item.name}
                              onSelect={() => {
                                setSelectedItemId(item.id);
                                setIsItemPopoverOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", selectedItemId === item.id ? "opacity-100" : "opacity-0")} />
                              {item.name} <span className="ml-auto text-xs text-slate-500 tabular-nums">({item.stockQuantity} in stock)</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                  <Label className="text-slate-700 dark:text-slate-300">Sales Tax</Label>
                  <div className="flex gap-2">
                    <Select value={selectedTaxTypeId} onValueChange={setSelectedTaxTypeId}>
                      <SelectTrigger className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700"><SelectValue/></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Tax</SelectItem>
                        {taxTypes.map(type => (
                            <SelectItem key={type.id} value={type.id}>
                                {type.name} ({type.rate}%)
                            </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => setIsManageTaxDialogOpen(true)}
                      className="h-10 w-10 shrink-0 rounded-xl border-slate-200/90 dark:border-slate-700"
                      aria-label="Manage tax types"
                    >
                        <Settings className="h-4 w-4"/>
                    </Button>
                  </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="quantity" className="text-slate-700 dark:text-slate-300">Quantity</Label>
                <Input
                  id="quantity"
                  type="number"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                  min="0.001"
                  step="any"
                  className="h-10 rounded-xl border-slate-200/90 dark:border-slate-700 tabular-nums"
                />
              </div>
            </CardContent>
            <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
              <Button
                className="h-10 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                onClick={handleAddItemToCart}
              >
                <Plus className="mr-2 h-4 w-4" /> Add to sale
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="overflow-hidden rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <CardHeader className="border-b border-slate-200/70 dark:border-slate-800 bg-[#eef5f2] dark:bg-emerald-950/35 px-6 py-4">
              <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#23433a] dark:text-emerald-200">
                <ShoppingCart className="h-4 w-4 text-[#0c6b53] dark:text-emerald-400"/> Current Sale
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                Review line items and taxes before completing the transaction.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 hover:bg-slate-50/70">
                    <TableHead className="px-6 text-slate-600 dark:text-slate-300">Item</TableHead>
                    <TableHead className="text-center text-slate-600 dark:text-slate-300">Qty</TableHead>
                    <TableHead className="text-right text-slate-600 dark:text-slate-300">Price</TableHead>
                    <TableHead className="text-right text-slate-600 dark:text-slate-300">Total</TableHead>
                    <TableHead className="w-14 pr-6"><span className="sr-only">Remove</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cart.length > 0 ? cart.map(item => (
                    <TableRow
                      key={`${item.id}-${item.taxType}`}
                      className="border-b border-slate-100 dark:border-slate-800/80 hover:bg-emerald-50/35 dark:hover:bg-emerald-950/20"
                    >
                      <TableCell className="px-6 font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                        {item.taxType && <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">({item.taxType})</span>}
                      </TableCell>
                      <TableCell className="text-center tabular-nums text-slate-700 dark:text-slate-300">{item.saleQuantity}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-700 dark:text-slate-300">{formatCurrency(item.price || 0)}</TableCell>
                      <TableCell className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency((item.price || 0) * item.saleQuantity)}</TableCell>
                      <TableCell className="pr-6">
                        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => handleRemoveItem(`${item.id}-${item.taxType}`)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                        <TableCell colSpan={5} className="h-28 text-center text-sm text-slate-500 dark:text-slate-400">
                            No items added to the sale yet.
                        </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                 <TableFooter className="bg-slate-50/80 dark:bg-slate-900/80">
                    <TableRow>
                        <TableCell colSpan={3} className="px-6 text-right text-slate-600 dark:text-slate-400">Subtotal</TableCell>
                        <TableCell className="text-right tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(subtotal)}</TableCell>
                        <TableCell />
                    </TableRow>
                    <TableRow>
                        <TableCell colSpan={3} className="px-6 text-right text-slate-600 dark:text-slate-400">Tax</TableCell>
                        <TableCell className="text-right tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(taxTotal)}</TableCell>
                        <TableCell />
                    </TableRow>
                    <TableRow>
                        <TableCell colSpan={3} className="px-6 text-right text-base font-bold text-slate-900 dark:text-slate-100">Total</TableCell>
                        <TableCell className="text-right text-base font-bold tabular-nums text-[#0c6b53] dark:text-emerald-400">{formatCurrency(grandTotal)}</TableCell>
                        <TableCell />
                    </TableRow>
                </TableFooter>
              </Table>
            </CardContent>
            <CardFooter className="border-t border-slate-100 dark:border-slate-800/80 px-6 py-4">
                <Button
                  className="h-11 w-full rounded-xl bg-[#0c6b53] hover:bg-[#095542] text-white font-medium shadow-xs"
                  onClick={handleCompleteSale}
                  disabled={cart.length === 0 || isProcessing}
                >
                    {isProcessing ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : null}
                    {isProcessing ? 'Processing...' : 'Complete sale'}
                </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
    
    <ManageTaxTypesDialog
        isOpen={isManageTaxDialogOpen}
        onOpenChange={setIsManageTaxDialogOpen}
        taxTypes={taxTypes}
        onTaxTypesChange={setTaxTypes}
    />
    </>
  );
}
