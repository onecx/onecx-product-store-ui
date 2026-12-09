import { Component, DestroyRef, EventEmitter, inject, OnInit, signal, viewChild } from '@angular/core'
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop'
import { AsyncPipe, Location } from '@angular/common'
import { ActivatedRoute, Router } from '@angular/router'
import { catchError, Observable, of, finalize, map, tap } from 'rxjs'
import { TranslateModule, TranslateService } from '@ngx-translate/core'

import { FloatLabelModule } from 'primeng/floatlabel'
import { InputGroupAddonModule } from 'primeng/inputgroupaddon'
import { InputGroupModule } from 'primeng/inputgroup'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { TabsModule } from 'primeng/tabs'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { Action, AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { PortalPageComponent } from '@onecx/angular-utils'

import {
  CreateProductRequest,
  ImagesInternalAPIService,
  Product,
  ProductsAPIService,
  RefType,
  UpdateProductRequest
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { injectInitializedSlotService } from 'src/app/shared/slot.initializer'
import { ProductAppsComponent } from './product-apps/product-apps.component'
import { ProductPropertyComponent } from './product-props/product-props.component'
import { ProductInternComponent } from './product-intern/product-intern.component'
import { ProductUseComponent, Workspace } from './product-use/product-use.component'
import { ProductDeleteComponent } from '../product-delete/product-delete.component'

export type ChangeMode = 'VIEW' | 'CREATE' | 'EDIT' | 'COPY'
export type LoadingState = 'initial' | 'ready' | 'loading' | 'timeout'

@Component({
  standalone: true,
  imports: [
    AngularAcceleratorModule,
    AsyncPipe,
    FloatLabelModule,
    InputGroupAddonModule,
    InputGroupModule,
    InputTextModule,
    MessageModule,
    TabsModule,
    TooltipModule,
    TranslateModule,
    // coponents
    PortalPageComponent,
    ProductAppsComponent,
    ProductDeleteComponent,
    ProductInternComponent,
    ProductPropertyComponent,
    ProductUseComponent
  ],
  templateUrl: './product-detail.component.html',
  styleUrls: ['./product-detail.component.scss']
})
export class ProductDetailComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef)
  private readonly router = inject(Router)
  private readonly route = inject(ActivatedRoute)
  private readonly user = inject(UserService)
  private readonly location = inject(Location)
  private readonly productApi = inject(ProductsAPIService)
  private readonly imageApi = inject(ImagesInternalAPIService)
  private readonly msgService = inject(PortalMessageService)
  private readonly translate = inject(TranslateService)
  private readonly slotService = injectInitializedSlotService()
  // signals
  public readonly productUsedName = signal<string | undefined>(undefined)
  public readonly productUsedByWorkspaces = signal<Workspace[]>([])
  public readonly productUseLoadingState = signal<LoadingState>('initial')
  // private timer to avoid long waits for getting workspace data
  private productUseTimeoutTimer: ReturnType<typeof setTimeout> | undefined
  private productUseStartTime: number | undefined
  private readonly MIN_LOADING_TIME = 1500 // 1.5 seconds
  private readonly MAX_LOADING_TIME = 4000 // 4 seconds
  // receive the slot output
  public readonly slotName = 'onecx-workspace-data'
  // EventEmitter is required here because ocx-slot [outputs] expects EventEmitter instances
  public readonly slotEmitter = new EventEmitter<Workspace[]>()
  public readonly isComponentDefined = toSignal(this.slotService.isSomeComponentDefinedForSlot(this.slotName), {
    initialValue: false
  })
  // dialog
  public exceptionKey: string | undefined
  public loading = false
  public actions$: Observable<Action[]> | undefined
  public changeMode: ChangeMode = 'VIEW'
  public dateFormat = 'medium'
  public uriFragment: string | null = null
  public productName: string | null = null
  public productId: string | undefined
  public headerImageUrl?: string
  public productDeleteVisible = false
  public selectedTabIndex = '0' // have to be a string, number does not work
  public currentLogoUrl: string | undefined = undefined
  // data
  public product$: Observable<Product | undefined> = of({} as Product)
  public product: Product | undefined = undefined
  public item4Delete: Product | undefined

  public readonly productPropsComponent = viewChild(ProductPropertyComponent)
  public readonly productInternComponent = viewChild(ProductInternComponent)

  constructor() {
    this.dateFormat = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
    this.productName = this.route.snapshot.paramMap.get('name') // ignores creation path '/new'
  }

  ngOnInit(): void {
    this.slotEmitter.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((res) => this.stopGettingProductUseData(res))
    this.item4Delete = undefined
    if (this.productName) {
      this.changeMode = 'VIEW'
      this.uriFragment = this.route.snapshot.fragment
      this.getProduct()
    } else {
      this.changeMode = 'CREATE'
      this.product$ = of({} as Product) // initialize with empty product
      this.preparePageAction() // neutral
    }
  }

  // triggered by URI
  private goToTab(product: Product | undefined) {
    const tabMap = new Map([
      ['props', '0'],
      ['apps', '1'],
      ['use', '2']
    ])
    this.onTabChange(tabMap.get(this.uriFragment ?? 'props') ?? '0', product)
  }
  public onTabChange(tabValue: string | number | undefined, product: Product | null | undefined): void {
    if (product) {
      this.selectedTabIndex = typeof tabValue === 'number' ? tabValue.toString() : (tabValue ?? '0')
      if (this.selectedTabIndex === '2') this.startGettingProductUseData(product)
    } else this.selectedTabIndex = '0'
  }

  /**
   * GETTING PRODUCT USE IN WORKSPACES
   * Triggered when the user opens the "Use" tab: a request is sent to the workspace service via slot,
   * the response is received via the slot emitter. The loading indicator is shown for at least MIN_LOADING_TIME;
   * if no response arrives within MAX_LOADING_TIME the state switches to "timeout".
   */
  private startGettingProductUseData(product: Product): void {
    if (this.productUseLoadingState() !== 'initial') return
    this.productUseLoadingState.set('loading')
    this.productUseStartTime = performance.now()
    clearTimeout(this.productUseTimeoutTimer)
    this.productUseTimeoutTimer = setTimeout(() => {
      if (this.productUseLoadingState() === 'loading') this.productUseLoadingState.set('timeout')
    }, this.MAX_LOADING_TIME)
    this.productUsedName.set(product.name) // activates the slot
  }

  private stopGettingProductUseData(workspaces: Workspace[]): void {
    this.productUsedByWorkspaces.set(workspaces)
    if (this.productUseStartTime) {
      // avoid flickering of the loading indicator
      const rest = this.MIN_LOADING_TIME - (performance.now() - this.productUseStartTime)
      if (rest > 0) {
        setTimeout(() => this.productUseLoadingState.set('ready'), rest)
      } else {
        this.productUseLoadingState.set('ready')
      }
    }
    clearTimeout(this.productUseTimeoutTimer)
    this.productUseTimeoutTimer = undefined
  }

  /** READ */
  private getProduct(): void {
    this.loading = true
    this.product$ = this.productApi.getProductByName({ name: this.productName! }).pipe(
      tap((data: Product) => {
        if (!data?.name) throw new Error('Product name is missing')
        this.preparePageAction(data)
      }),
      map((data: Product) => {
        this.productId = data.id
        this.currentLogoUrl = this.getLogoUrl(data)
        this.goToTab(data)
        data.classifications?.sort(Utils.sortByLocale)
        return { ...data, classifications: data.classifications }
      }),
      catchError((err) => {
        this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PRODUCT'
        console.error('getProductByName', err)
        return of(undefined)
      }),
      finalize(() => (this.loading = false)),
      takeUntilDestroyed(this.destroyRef)
    )
  }

  public preparePageAction(product?: Product): void {
    this.actions$ = this.translate
      .get([
        'ACTIONS.COPY.LABEL',
        'ACTIONS.COPY.PRODUCT.HEADER',
        'ACTIONS.DELETE.LABEL',
        'ACTIONS.DELETE.PRODUCT.TOOLTIP',
        'ACTIONS.DELETE.MESSAGE',
        'ACTIONS.EDIT.LABEL',
        'ACTIONS.EDIT.PRODUCT.TOOLTIP',
        'ACTIONS.CANCEL',
        'ACTIONS.TOOLTIPS.CANCEL',
        'ACTIONS.SAVE',
        'ACTIONS.TOOLTIPS.SAVE',
        'ACTIONS.NAVIGATION.BACK',
        'ACTIONS.NAVIGATION.BACK.TOOLTIP'
      ])
      .pipe(
        map((data) => {
          return [
            {
              label: data['ACTIONS.NAVIGATION.BACK'],
              title: data['ACTIONS.NAVIGATION.BACK.TOOLTIP'],
              actionCallback: () => this.onClose(),
              icon: 'pi pi-arrow-left',
              show: 'always',
              conditional: true,
              showCondition: product && this.changeMode === 'VIEW'
            },
            {
              label: data['ACTIONS.EDIT.LABEL'],
              title: data['ACTIONS.EDIT.PRODUCT.TOOLTIP'],
              actionCallback: () => this.onEdit(),
              icon: 'pi pi-pencil',
              show: 'always',
              conditional: true,
              showCondition: product && this.changeMode === 'VIEW' && ['0', '3'].includes(this.selectedTabIndex),
              permission: 'PRODUCT#EDIT'
            },
            {
              label: data['ACTIONS.CANCEL'],
              title: data['ACTIONS.TOOLTIPS.CANCEL'],
              actionCallback: () => this.onCancel(product),
              icon: 'pi pi-times',
              show: 'always',
              conditional: true,
              showCondition: this.changeMode !== 'VIEW'
            },
            {
              label: data['ACTIONS.SAVE'],
              title: data['ACTIONS.TOOLTIPS.SAVE'],
              actionCallback: () => this.onSaveProduct(),
              icon: 'pi pi-save',
              show: 'always',
              conditional: true,
              showCondition: this.changeMode !== 'VIEW',
              permission: 'PRODUCT#EDIT'
            },
            {
              label: data['ACTIONS.COPY.LABEL'],
              title: data['ACTIONS.COPY.PRODUCT.HEADER'],
              actionCallback: () => this.onCopy(product),
              icon: 'pi pi-copy',
              show: 'asOverflow',
              conditional: true,
              showCondition: product && this.changeMode === 'VIEW' && this.selectedTabIndex === '0',
              permission: 'PRODUCT#CREATE'
            },
            {
              label: data['ACTIONS.DELETE.LABEL'],
              title: data['ACTIONS.DELETE.PRODUCT.TOOLTIP'],
              actionCallback: () => this.onDelete(product),
              icon: 'pi pi-trash',
              show: 'asOverflow',
              conditional: true,
              showCondition: product && this.changeMode === 'VIEW',
              permission: 'PRODUCT#DELETE'
            }
          ]
        })
      )
  }

  public onClose() {
    this.location.back()
  }

  /** CHANGE entry action */
  public onCopy(product: any): void {
    this.changeMode = 'COPY'
    this.preparePageAction(product)
  }
  public onEdit() {
    this.changeMode = 'EDIT'
    this.getProduct()
  }

  /** CHANGE leave action */
  public onCancel(product?: Product) {
    if (this.changeMode === 'EDIT') {
      this.changeMode = 'VIEW'
      this.preparePageAction(product)
    }
    if (['COPY', 'CREATE'].includes(this.changeMode)) this.onClose()
  }

  public onSaveProduct() {
    console.log('onSaveProduct called', this.changeMode)
    let internals: Partial<Product> | undefined = undefined
    if (this.changeMode !== 'EDIT') {
      internals = this.productInternComponent()?.onSave()
    }
    const props = this.productPropsComponent()?.onSave()
    if (props) {
      if (this.changeMode === 'EDIT') {
        this.updateProduct(props, internals)
      } else {
        this.createProduct(props, internals) // CREATE, COPY
      }
    }
  }

  /** CHANGE execute */
  private updateProduct(props: Partial<Product>, internals?: Partial<Product>) {
    if (this.productId)
      this.productApi
        .updateProduct({
          id: this.productId,
          // props does not contain the name because it is not changable
          updateProductRequest: { ...props, ...internals, name: this.productName } as UpdateProductRequest
        })
        .subscribe({
          next: (data) => {
            this.msgService.success({ summaryKey: 'ACTIONS.EDIT.PRODUCT.OK' })
            this.cleanupAfterDataChanged(data)
          },
          error: (err) => this.displaySaveError(err)
        })
  }
  private createProduct(props: Partial<Product>, internals: Partial<Product> | undefined) {
    this.changeMode = 'CREATE'
    this.productApi
      .createProduct({
        createProductRequest: { ...props, ...internals } as CreateProductRequest
      })
      .subscribe({
        next: (data) => {
          this.msgService.success({ summaryKey: 'ACTIONS.CREATE.PRODUCT.OK' })
          this.router.navigate(['../', data?.name], { relativeTo: this.route }).catch((err) => console.error(err))
          this.cleanupAfterDataChanged(data)
        },
        error: (err) => this.displaySaveError(err)
      })
  }

  private displaySaveError(err: any) {
    const summaryKey = 'ACTIONS.' + this.changeMode + '.PRODUCT.NOK'
    const extKeyPart = err.error?.detail.indexOf('ui_product_base_path') > 0 ? 'BASEPATH' : 'NAME'
    if (err.error?.errorCode === 'PERSIST_ENTITY_FAILED') {
      this.msgService.error({
        summaryKey: summaryKey,
        detailKey: 'VALIDATION.PRODUCT.UNIQUE_CONSTRAINT.' + extKeyPart
      })
    } else {
      this.msgService.error({ summaryKey: summaryKey })
    }
  }

  private cleanupAfterDataChanged(product: Product) {
    this.changeMode = 'VIEW'
    this.productId = product.id
    this.productName = product.name
    this.currentLogoUrl = this.getLogoUrl(product)
    // refresh the bound product so child components (props, apps, intern) display the saved data
    product.classifications?.sort(Utils.sortByLocale)
    const prod = { ...product, classifications: product.classifications }
    this.preparePageAction(prod)
    // update observable with response data
    this.product$ = new Observable((sub) => sub.next(prod))
  }

  public onDelete(product?: Product): void {
    this.item4Delete = product
    this.productDeleteVisible = true
  }
  public onProductDeleted(deleted: boolean): void {
    this.productDeleteVisible = false
    if (deleted) {
      this.router.navigate(['../'], { relativeTo: this.route }).catch((err) => console.error(err))
    }
  }

  private getLogoUrl(product: Product): string {
    if (product?.imageUrl) return product?.imageUrl
    else return Utils.bffImageUrl(this.imageApi.configuration.basePath, product?.name, RefType.Logo)
  }
}
