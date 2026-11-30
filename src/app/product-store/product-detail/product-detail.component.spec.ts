import { ComponentFixture, fakeAsync, TestBed, tick, waitForAsync } from '@angular/core/testing'
import { Location } from '@angular/common'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { provideRouter, Router } from '@angular/router'
import { BehaviorSubject, of, throwError } from 'rxjs'

import { ConfigurationService, PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { SlotService } from '@onecx/angular-remote-components'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { PermissionService } from '@onecx/angular-utils'

import { Product, ProductsAPIService, ImagesInternalAPIService } from 'src/app/shared/generated'
import { ProductDetailComponent } from './product-detail.component'
import { ProductPropertyComponent } from './product-props/product-props.component'
import { ProductInternComponent } from './product-intern/product-intern.component'
import { Workspace } from './product-use/product-use.component'

const productProps: Product = {
  id: 'id',
  name: 'name',
  displayName: 'Product Name',
  basePath: 'basePath',
  imageUrl: 'imageUrl',
  version: 'version'
}
const productInternals: Partial<Product> = {
  operator: true,
  undeployed: true,
  multitenancy: false
}
const product: Product = { ...productProps, ...productInternals }

class MockProductPropertyComponent {
  public onSave(): Partial<Product> {
    return productProps
  }
}
class MockProductInternComponent {
  public onSave(): Partial<Product> {
    return productInternals
  }
}

describe('ProductDetailComponent', () => {
  let component: ProductDetailComponent
  let fixture: ComponentFixture<ProductDetailComponent>
  let router: Router
  const mockPropsComponent = new MockProductPropertyComponent()
  const mockInternComponent = new MockProductInternComponent()

  const productApiSpy = {
    createProduct: jasmine.createSpy('createProduct').and.returnValue(of({})),
    updateProduct: jasmine.createSpy('updateProduct').and.returnValue(of({})),
    deleteProduct: jasmine.createSpy('deleteProduct').and.returnValue(of({})),
    getProductByName: jasmine.createSpy('getProductByName').and.returnValue(of({})),
    getProductSearchCriteria: jasmine.createSpy('getProductSearchCriteria').and.returnValue(of({}))
  }
  const locationSpy = jasmine.createSpyObj<Location>('Location', ['back'])
  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const configServiceSpy = {
    getProperty: jasmine.createSpy('getProperty').and.returnValue('123'),
    getPortal: jasmine.createSpy('getPortal').and.returnValue({
      themeId: '1234',
      portalName: 'test',
      baseUrl: '/',
      microfrontendRegistrations: []
    }),
    lang: 'en'
  }
  const mockUserService = {
    lang$: new BehaviorSubject<string>('en'),
    hasPermission: jasmine.createSpy('hasPermission').and.callFake((permission) => {
      return ['PRODUCT#CREATE', 'PRODUCT#EDIT', 'PRODUCT#VIEW'].includes(permission)
    })
  }

  const mockSlotService = jasmine.createSpyObj('SlotService', ['init', 'isSomeComponentDefinedForSlot'])

  const imageApiSpy = {
    getImage: jasmine.createSpy('getImage').and.returnValue(of({})),
    uploadImage: jasmine.createSpy('uploadImage').and.returnValue(of({})),
    deleteImage: jasmine.createSpy('deleteImage').and.returnValue(of({})),
    configuration: { basePath: 'basepath' }
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [ProductDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        provideRouter([{ path: '', component: ProductDetailComponent }]),
        { provide: Location, useValue: locationSpy },
        { provide: SlotService, useValue: mockSlotService }
      ]
    })
      .overrideComponent(ProductDetailComponent, {
        add: {
          providers: [
            { provide: PermissionService, useValue: { hasPermission: () => of(true) } },
            { provide: ProductsAPIService, useValue: productApiSpy },
            { provide: ImagesInternalAPIService, useValue: imageApiSpy },
            { provide: PortalMessageService, useValue: msgServiceSpy },
            { provide: ConfigurationService, useValue: configServiceSpy },
            { provide: UserService, useValue: mockUserService }
          ]
        }
      })
      .overrideComponent(ProductPropertyComponent, {
        add: {
          providers: [
            { provide: ProductsAPIService, useValue: productApiSpy },
            { provide: ImagesInternalAPIService, useValue: imageApiSpy },
            { provide: PortalMessageService, useValue: msgServiceSpy }
          ]
        }
      })
      .compileComponents()
  }))

  beforeEach(() => {
    mockSlotService.init.and.returnValue(Promise.resolve())
    mockSlotService.isSomeComponentDefinedForSlot.and.returnValue(of(true))
    fixture = TestBed.createComponent(ProductDetailComponent)
    component = fixture.componentInstance
    router = TestBed.inject(Router)
    fixture.detectChanges()
  })

  afterEach(() => {
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    productApiSpy.getProductByName.calls.reset()
    productApiSpy.createProduct.calls.reset()
    productApiSpy.updateProduct.calls.reset()
    productApiSpy.deleteProduct.calls.reset()
    //
    productApiSpy.getProductByName.and.returnValue(of({}))
    productApiSpy.createProduct.and.returnValue(of({}))
    productApiSpy.updateProduct.and.returnValue(of({}))
    productApiSpy.deleteProduct.and.returnValue(of({}))
    //
    productApiSpy.getProductSearchCriteria.calls.reset()
    productApiSpy.getProductSearchCriteria.and.returnValue(of({}))
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  describe('slot service', () => {
    it('should test if a component is assigned to the slot', () => {
      expect(mockSlotService.isSomeComponentDefinedForSlot).toHaveBeenCalledWith(component.slotName)
      expect(component.isComponentDefined()).toBeTrue()
    })
  })

  describe('getting product use data', () => {
    const workspaces = [{ name: 'ws1', displayName: 'Workspace 1' }] as Workspace[]

    it('should start loading when the use tab is selected', () => {
      component.onTabChange('2', product)

      expect(component.selectedTabIndex).toBe('2')
      expect(component.productUseLoadingState()).toBe('loading')
      expect(component.productUsedName()).toBe(product.name)
    })

    it('should not start loading when another tab is selected', () => {
      component.onTabChange('1', product)

      expect(component.productUseLoadingState()).toBe('initial')
      expect(component.productUsedName()).toBeUndefined()
    })

    it('should not restart loading when already started', () => {
      component.onTabChange('2', product)
      component.productUsedName.set(undefined)

      component.onTabChange('2', product)

      expect(component.productUsedName()).toBeUndefined()
    })

    it('should switch to timeout when no data is received in time', fakeAsync(() => {
      component.onTabChange('2', product)

      tick(component['MAX_LOADING_TIME'] + 100)

      expect(component.productUseLoadingState()).toBe('timeout')
    }))

    it('should become ready immediately when min loading time is over', fakeAsync(() => {
      component.onTabChange('2', product)
      component['productUseStartTime'] = performance.now() - component['MIN_LOADING_TIME'] - 1

      component.slotEmitter.emit(workspaces)

      expect(component.productUsedByWorkspaces()).toEqual(workspaces)
      expect(component.productUseLoadingState()).toBe('ready')
    }))

    it('should become ready after min loading time when data is received too fast', fakeAsync(() => {
      component.onTabChange('2', product)

      component.slotEmitter.emit(workspaces)
      expect(component.productUseLoadingState()).toBe('loading')
      tick(component['MIN_LOADING_TIME'])

      expect(component.productUseLoadingState()).toBe('ready')
    }))

    it('should not change state when data is received without a started process', () => {
      component.slotEmitter.emit(workspaces)

      expect(component.productUsedByWorkspaces()).toEqual(workspaces)
      expect(component.productUseLoadingState()).toBe('initial')
    })
  })

  describe('initialize', () => {
    it('should be set up correctly onInit if there is a product name', () => {
      component.productName = 'name'

      component.ngOnInit()

      expect(component.changeMode).toEqual('VIEW')
    })

    it('should be set up correctly onInit if no product name', () => {
      component.productName = null

      component.ngOnInit()

      expect(component.changeMode).toEqual('CREATE')
    })

    it('should get product onInit - successful: found', fakeAsync(() => {
      productApiSpy.getProductByName.and.returnValue(of(product))
      component.productName = product.name

      component.ngOnInit()
      tick()

      expect(component.product?.id).toBe(product.id)
    }))

    it('should get product onInit - failed: not found', fakeAsync(() => {
      const errorResponse = { status: 404, statusText: 'Not Found' }
      productApiSpy.getProductByName.and.returnValue(throwError(() => errorResponse))
      component.productName = 'unknown'
      spyOn(console, 'error')

      component.ngOnInit()
      tick()

      expect(component.product).toBeUndefined()
      expect(component.exceptionKey).toEqual('EXCEPTIONS.HTTP_STATUS_' + errorResponse.status + '.PRODUCT')
      expect(console.error).toHaveBeenCalledWith('getProductByName', errorResponse)
    }))
  })

  describe('changes', () => {
    beforeEach(() => {
      // productPropsComponent/productInternComponent are viewChild() signals; override the getter for the test
      ;(component as any).productPropsComponent = () => mockPropsComponent as unknown as ProductPropertyComponent
      ;(component as any).productInternComponent = () => mockInternComponent as unknown as ProductInternComponent
      component.productName = product.name
      component.productId = product.id
    })

    it('should save edited product - successful', () => {
      productApiSpy.updateProduct.and.returnValue(of(product))
      component.changeMode = 'EDIT'

      component.onSaveProduct()

      expect(component.changeMode).toEqual('VIEW')
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.PRODUCT.OK' })
    })

    it('should save edited product - failed', () => {
      const errorResponse = { status: 400, statusText: 'Failed' }
      productApiSpy.updateProduct.and.returnValue(throwError(() => errorResponse))
      component.changeMode = 'EDIT'

      component.onSaveProduct()

      expect(component.changeMode).toEqual('EDIT')
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.PRODUCT.NOK' })
    })

    it('should save created product - successful', () => {
      productApiSpy.createProduct.and.returnValue(of({ ...product, id: undefined }))
      component.changeMode = 'CREATE'
      const routerSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true))

      component.onSaveProduct()
      component.product$.subscribe()

      expect(component.changeMode).toEqual('VIEW')
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.PRODUCT.OK' })
      expect(routerSpy).toHaveBeenCalledWith(['../', product.name], jasmine.any(Object))
    })

    it('should log error when created product navigation fails', async () => {
      const error = new Error('navigation failed')
      productApiSpy.createProduct.and.returnValue(of({ ...product, id: undefined, name: product.name }))
      component.changeMode = 'CREATE'
      spyOn(console, 'error')
      spyOn(router, 'navigate').and.returnValue(Promise.reject(error))

      component.onSaveProduct()
      await Promise.resolve()

      expect(console.error).toHaveBeenCalledWith(error)
    })

    it('should save created product - failed', () => {
      const errorResponse = { status: 400, statusText: 'Failed' }
      productApiSpy.createProduct.and.returnValue(throwError(() => errorResponse))
      component.changeMode = 'CREATE'

      component.onSaveProduct()

      expect(component.changeMode).toEqual('CREATE')
      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.PRODUCT.NOK' })
    })

    it('should save created product - failed: existing name', () => {
      const errorResponse = {
        status: 400,
        statusText: 'Failed',
        error: { errorCode: 'PERSIST_ENTITY_FAILED', detail: ' ...ui_product_name...' }
      }
      productApiSpy.createProduct.and.returnValue(throwError(() => errorResponse))
      component.changeMode = 'CREATE'

      component.onSaveProduct()

      expect(component.changeMode).toEqual('CREATE')
      expect(msgServiceSpy.error).toHaveBeenCalledWith({
        summaryKey: 'ACTIONS.CREATE.PRODUCT.NOK',
        detailKey: 'VALIDATION.PRODUCT.UNIQUE_CONSTRAINT.NAME'
      })
    })

    it('should save created product - failed: existing basepath', () => {
      const errorResponse = {
        status: 400,
        statusText: 'Failed',
        error: { errorCode: 'PERSIST_ENTITY_FAILED', detail: ' ...ui_product_base_path...' }
      }
      productApiSpy.createProduct.and.returnValue(throwError(() => errorResponse))
      component.changeMode = 'CREATE'

      component.onSaveProduct()

      expect(component.changeMode).toEqual('CREATE')
      expect(msgServiceSpy.error).toHaveBeenCalledWith({
        summaryKey: 'ACTIONS.CREATE.PRODUCT.NOK',
        detailKey: 'VALIDATION.PRODUCT.UNIQUE_CONSTRAINT.BASEPATH'
      })
    })
  })

  describe('deletion', () => {
    it('should behave correctly deleted', () => {
      component.onDelete(product)

      expect(component.item4Delete).toEqual(product)
      expect(component.productDeleteVisible).toBe(true)
    })

    it('should navigate away when product was deleted', () => {
      component.productDeleteVisible = true
      const routerSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true))

      component.onProductDeleted(true)

      expect(component.productDeleteVisible).toBe(false)
      expect(routerSpy).toHaveBeenCalledWith(['../'], jasmine.any(Object))
    })

    it('should log error when product deletion navigation fails', async () => {
      const error = new Error('navigation failed')
      component.productDeleteVisible = true
      spyOn(console, 'error')
      spyOn(router, 'navigate').and.returnValue(Promise.reject(error))

      component.onProductDeleted(true)
      await Promise.resolve()

      expect(console.error).toHaveBeenCalledWith(error)
    })

    it('should not navigate when deletion was cancelled', () => {
      component.productDeleteVisible = true
      const routerSpy = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true))

      component.onProductDeleted(false)

      expect(component.productDeleteVisible).toBe(false)
      expect(routerSpy).not.toHaveBeenCalled()
    })
  })

  describe('language', () => {
    it('should call this.user.lang$ from the constructor and set this.dateFormat to default format if user.lang$ is de', () => {
      mockUserService.lang$.next('de')
      fixture = TestBed.createComponent(ProductDetailComponent)
      component = fixture.componentInstance
      fixture.detectChanges()
      expect(component.dateFormat).toEqual('dd.MM.yyyy HH:mm:ss')
    })
  })

  describe('UI actions', () => {
    it('should go directly to apps TAB', () => {
      component.uriFragment = 'apps'
      component['goToTab'](product)

      expect(component.selectedTabIndex).toEqual('1')
    })

    it('should go to props TAB if there is no URI fragment', () => {
      component.uriFragment = null
      component['goToTab'](product)

      expect(component.selectedTabIndex).toEqual('0')
    })

    it('should behave correctly onTabChange: 1', () => {
      component.onTabChange(1, product)

      expect(component.selectedTabIndex).toEqual('1')
    })

    it('should behave correctly onTabChange: string index', () => {
      component.onTabChange('1', product)

      expect(component.selectedTabIndex).toEqual('1')
    })

    it('should behave correctly onTabChange: string index', () => {
      component.onTabChange('1')

      expect(component.selectedTabIndex).toEqual('0')
    })

    it('should use first tab when onTabChange receives undefined', () => {
      component.onTabChange(undefined, product)

      expect(component.selectedTabIndex).toEqual('0')
      expect(component.productUseLoadingState()).toBe('initial')
    })
  })

  describe('action buttons', () => {
    it('should prepare action buttons on init', () => {
      spyOn(component, 'onClose')
      spyOn(component, 'onCopy')
      spyOn(component, 'onEdit')
      spyOn(component, 'onCancel')
      spyOn(component, 'onSaveProduct')
      component.item4Delete = product
      component.changeMode = 'VIEW'

      component.ngOnInit()

      let actions: any = []
      component.actions$!.subscribe((act) => (actions = act))

      actions[0].actionCallback()
      actions[1].actionCallback()
      actions[2].actionCallback()
      actions[3].actionCallback()
      actions[4].actionCallback()
      actions[5].actionCallback()

      expect(component.onClose).toHaveBeenCalled()
      expect(component.onCopy).toHaveBeenCalled()
      expect(component.onEdit).toHaveBeenCalled()
      expect(component.onCancel).toHaveBeenCalled()
      expect(component.onSaveProduct).toHaveBeenCalled()
    })

    it('should fulfill all conditions for detail button', () => {
      spyOn(component, 'onEdit')
      component.changeMode = 'VIEW'

      component.preparePageAction(product)

      let actions: any = []
      component.actions$!.subscribe((act) => (actions = act))

      actions[1].actionCallback()

      expect(component.onEdit).toHaveBeenCalled()
    })

    it('should navigate back when closing', () => {
      component.onClose()

      expect(locationSpy.back).toHaveBeenCalled()
    })

    it('should behave correctly onCopy', () => {
      component.onCopy({})

      expect(component.changeMode).toEqual('COPY')
    })

    it('should behave correctly onEdit - no image URL', () => {
      productApiSpy.getProductByName.and.returnValue(of({ ...product, imageUrl: undefined }))
      component.productName = product.name

      component.ngOnInit()

      component.product$.subscribe()

      component.onEdit()

      expect(component.changeMode).toEqual('EDIT')
      expect(component.productId).toBe(product.id)
    })

    it('should behave correctly onCancel in edit mode', () => {
      component.changeMode = 'EDIT'

      component.onCancel(product)

      expect(component.changeMode).toEqual('VIEW')
    })

    it('should behave correctly onCancel in new mode', () => {
      spyOn(component, 'onClose')
      component.changeMode = 'CREATE'

      component.onCancel(product)

      expect(component.onClose).toHaveBeenCalled()
    })

    it('should behave correctly onCancel in copy mode', () => {
      spyOn(component, 'onClose')
      component.changeMode = 'COPY'

      component.onCancel(product)

      expect(component.onClose).toHaveBeenCalled()
    })
  })
})
