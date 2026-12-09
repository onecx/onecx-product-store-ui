import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, input, output } from '@angular/core'
import { AsyncPipe } from '@angular/common'
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators
} from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'
import { map, of, Observable, catchError } from 'rxjs'

import { AutoCompleteModule } from 'primeng/autocomplete'
import { ButtonModule } from 'primeng/button'
import { CheckboxModule } from 'primeng/checkbox'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { SelectItem } from 'primeng/api'
import { SelectModule } from 'primeng/select'
import { TextareaModule } from 'primeng/textarea'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService } from '@onecx/angular-integration-interface'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'

import {
  ImagesInternalAPIService,
  Product,
  ProductCriteria,
  ProductsAPIService,
  RefType
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { IconService } from 'src/app/shared/iconservice'
import { ChangeMode } from '../product-detail.component'

export interface ProductPropsForm {
  id: FormControl<string | null>
  name: FormControl<string | null>
  version: FormControl<string | null>
  description: FormControl<string | null>
  provider: FormControl<string | null>
  imageUrl: FormControl<string | null>
  basePath: FormControl<string | null>
  displayName: FormControl<string | null>
  iconName: FormControl<string | null>
  classifications: FormControl<string[] | null>
}

export function productNameValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = control.value
    if (!value) return null
    return ['new', 'apps'].includes(value) ? { invalidProductName: true } : null
  }
}

@Component({
  selector: 'app-product-props',
  standalone: true,
  imports: [
    AngularAcceleratorModule,
    AsyncPipe,
    AutoCompleteModule,
    ButtonModule,
    CheckboxModule,
    FloatLabelModule,
    InputTextModule,
    MessageModule,
    ReactiveFormsModule,
    SelectModule,
    TextareaModule,
    TooltipModule,
    TranslateModule
  ],
  templateUrl: './product-props.component.html',
  styleUrls: ['./product-props.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProductPropertyComponent {
  private readonly icon = inject(IconService)
  private readonly elements = inject(ElementRef)
  private readonly productApi = inject(ProductsAPIService)
  private readonly imageApi = inject(ImagesInternalAPIService)
  private readonly msgService = inject(PortalMessageService)
  // input
  public readonly product = input<Product>()
  public readonly changeMode = input<ChangeMode>('VIEW')
  public readonly currentLogoUrl = output<string | undefined>()

  public criteria$: Observable<ProductCriteria> = of({})
  public propsForm: FormGroup<ProductPropsForm>
  public productId: string | undefined
  public productName: string | null | undefined
  public fetchingImageUrl: string | undefined
  public onImageLoadError = false
  public iconItems: SelectItem[] = []
  public externUrlPattern = 'http(s)://path-to-image'
  public providerFiltered: string[] = []
  public classesFiltered: string[] = []

  constructor() {
    this.propsForm = new FormGroup<ProductPropsForm>({
      id: new FormControl(null),
      name: new FormControl(null, [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(255),
        Validators.pattern('^[a-zA-Z0-9_-]+$'),
        productNameValidator()
      ]),
      displayName: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(255)]),
      version: new FormControl(null, [Validators.required, Validators.maxLength(255)]),
      description: new FormControl(null, [Validators.maxLength(255)]),
      provider: new FormControl(null, [Validators.maxLength(255)]),
      imageUrl: new FormControl(null, [Validators.maxLength(255)]),
      basePath: new FormControl(null, [Validators.required, Validators.maxLength(255)]),
      iconName: new FormControl(null, [Validators.maxLength(255)]),
      classifications: new FormControl(null, [Validators.maxLength(255)])
    })
    this.iconItems.push(...this.icon.icons.map((i) => ({ label: i, value: i })))
    this.iconItems.sort(Utils.dropDownSortItemsByLabel)

    // replaces ngOnChanges: signal inputs don't trigger it
    effect(() => {
      const product = this.product()
      if (product) {
        this.propsForm.patchValue({ ...product })
        if (this.changeMode() === 'COPY') this.productId = undefined
        this.productName = product.name // business key => manage the change!
        this.fetchingImageUrl = product.imageUrl
        if (!this.fetchingImageUrl || this.fetchingImageUrl === '') this.prepareImageUrl(product.name)
      } else {
        this.propsForm.reset()
        this.fetchingImageUrl = undefined
      }
      this.currentLogoUrl.emit(this.fetchingImageUrl)
      // mode & form
      this.propsForm.disable()
      if (this.changeMode() !== 'VIEW') {
        this.getCriteria()
        this.propsForm.enable()
      }
      if (this.changeMode() === 'EDIT') this.propsForm.controls['name'].disable()
    })
  }

  /** SAVE product - triggered by detail page action
   */
  public onSave(): Partial<Product> | undefined {
    let props: Partial<Product> | undefined = undefined
    if (this.propsForm.valid) {
      props = {
        name: this.propsForm.value['name'] ?? undefined, // on create only (enabled form control)
        version: this.propsForm.value['version']!,
        description: this.propsForm.value['description'] ?? undefined,
        displayName: this.propsForm.value['displayName']!,
        provider: this.propsForm.value['provider'] ?? undefined,
        basePath: this.propsForm.value['basePath']!,
        iconName: this.propsForm.value['iconName'] ?? undefined,
        imageUrl: this.propsForm.controls['imageUrl'].value ?? undefined,
        classifications: Utils.convertToUniqueStringArray(this.propsForm.value['classifications'])
      }
    } else {
      this.msgService.error({ summaryKey: 'VALIDATION.FORM_INVALID' })
      // set focus to first invalid field
      const invalidControl = this.elements.nativeElement.querySelector('input.ng-invalid')
      if (invalidControl) invalidControl.focus()
    }
    return props
  }

  /** File Handling
   */
  public onFileUpload(ev: Event): void {
    const workspaceName = this.propsForm.controls['name'].value
    if (!workspaceName || workspaceName === '') {
      this.msgService.error({
        summaryKey: 'IMAGE.CONSTRAINT_FAILED',
        detailKey: 'IMAGE.CONSTRAINT_NAME'
      })
      return
    }
    if (ev.target && (ev.target as HTMLInputElement).files) {
      const files = (ev.target as HTMLInputElement).files
      if (files) {
        if (files[0].size > 200000) {
          this.msgService.error({
            summaryKey: 'IMAGE.CONSTRAINT_FAILED',
            detailKey: 'IMAGE.CONSTRAINT_SIZE'
          })
        } else if (/^.*.(jpg|jpeg|png)$/.exec(files[0].name)) {
          this.saveImage(workspaceName, files) // store image
        } else {
          this.msgService.error({
            summaryKey: 'IMAGE.CONSTRAINT_FAILED',
            detailKey: 'IMAGE.CONSTRAINT_FILE_TYPE'
          })
        }
      }
    } else {
      this.msgService.error({
        summaryKey: 'IMAGE.CONSTRAINT_FAILED',
        detailKey: 'IMAGE.CONSTRAINT_FILE_MISSING'
      })
    }
  }

  /**
   * IMAGE
   */
  private saveImage(name: string, files: FileList) {
    const blob = new Blob([files[0]], { type: files[0].type })
    this.prepareImageUrl() // reset - important to trigger the change in UI
    this.currentLogoUrl.emit(this.fetchingImageUrl)
    const saveRequestParameter = {
      contentLength: files.length,
      refId: name,
      refType: RefType.Logo,
      body: blob
    }
    this.imageApi.uploadImage(saveRequestParameter).subscribe(() => {
      this.prepareImageUrl(name)
      this.msgService.success({ summaryKey: 'IMAGE.UPLOAD_SUCCESS' })
      this.currentLogoUrl.emit(this.fetchingImageUrl)
    })
  }

  public onRemoveLogo() {
    const productName = this.propsForm.controls['name'].value
    if (productName) {
      if (this.propsForm.get('imageUrl')?.value) {
        this.propsForm.get('imageUrl')?.setValue(null)
        this.prepareImageUrl(productName)
      } else {
        this.imageApi.deleteImage({ refId: productName, refType: RefType.Logo }).subscribe({
          next: () => {
            this.prepareImageUrl() // reset - important to trigger the change in UI
            this.currentLogoUrl.emit(this.fetchingImageUrl)
            this.msgService.success({ summaryKey: 'IMAGE.REMOVE_SUCCESS' })
            if (!this.propsForm.get('imageUrl')?.value) this.onImageLoadError = true
          },
          error: (err) => {
            console.error('deleteImage', err)
          }
        })
      }
    }
  }
  private prepareImageUrl(name?: string): void {
    this.onImageLoadError = false // reset!
    this.fetchingImageUrl = name
      ? Utils.bffImageUrl(this.imageApi.configuration.basePath, name, RefType.Logo)
      : undefined
  }

  // changes on external log URL field: user enters text (change) or paste something
  public onInputChange(product: Product | undefined, event: Event): void {
    this.onImageLoadError = false // reset!
    this.fetchingImageUrl = (event.target as HTMLInputElement).value
    if (!this.fetchingImageUrl || this.fetchingImageUrl === '') {
      this.prepareImageUrl(product?.name)
    }
    this.currentLogoUrl.emit(this.fetchingImageUrl)
  }

  /**
   * CRITERIA
   */
  private getCriteria(): void {
    this.criteria$ = this.productApi.getProductSearchCriteria().pipe(
      map((data: ProductCriteria) => ({
        providers: data.providers?.sort(Utils.sortByLocale),
        classifications: data.classifications?.sort(Utils.sortByLocale)
      })),
      catchError((err) => {
        console.error('getProductSearchCriteria', err)
        return of({ providers: [], classifications: [] })
      })
    )
  }

  /**
   * FILTER for Autocomplete fields: providers, classifications
   */
  public filterProviders(event: { query: string }, providers?: string[]) {
    if (!providers) {
      this.providerFiltered = []
      return
    }
    const query = event.query.toLowerCase()
    this.providerFiltered = providers.filter((p) => p.toLowerCase().includes(query))
    this.providerFiltered.sort(Utils.sortByLocale)
  }
  public filterClasses(event: { query: string }, classifications?: string[]) {
    if (!classifications) {
      this.classesFiltered = []
      return
    }
    const query = event.query.toLowerCase()
    const filtered = classifications.filter((p) => p.toLowerCase().includes(query))
    // in case not found then add this to the list (to be a new item)
    this.classesFiltered = filtered.length > 0 ? filtered : [event.query]
    this.classesFiltered.sort(Utils.sortByLocale)
  }
}
